// Single-worker GRU. The flat parameter order matches the TinyLM file reader.
enum { W = 64, R = 3 * W, V = 32768, T = 32, N = (V + 2) * W + V + 2 * R * (W + 1) };
extern float js_expf(float) __attribute__((import_module("env"), import_name("expf")));
extern float js_logf(float) __attribute__((import_module("env"), import_name("logf")));
extern float js_tanhf(float) __attribute__((import_module("env"), import_name("tanhf")));
static float weights[N], grad[N], first[N], second[N], scores[V];
static unsigned counts[V];
static int vocab, bias, input, recurrent, ib, rb, size;
static unsigned seed = 427;

static float random01(void) {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return (seed >> 8) * 0x1p-24f;
}

static float mask(float drop) {
    return random01() < drop ? 0 : 1 / (1 - drop);
}

static float sigmoid(float x) { return 1 / (1 + js_expf(-x)); }

float *parameters(void) { return weights; }
unsigned *buffer(void) { return counts; }

int init(int words) {
    if (words < 2 || words > V) return 0;
    vocab = words;
    bias = (words + 2) * W;
    input = bias + words;
    recurrent = input + R * W;
    ib = recurrent + R * W;
    rb = ib + R;
    size = rb + R;
    for (int i = 0; i < size; ++i)
        weights[i] = (2 * random01() - 1) * (i < bias ? .34641f : .125f);
    for (int i = 0; i < words; ++i)
        weights[bias + i] = .65f * js_logf(buffer()[i] + .5f);
    return size;
}

static float dot(int at, const float *x) {
    float sum = 0;
    for (int i = 0; i < W; ++i) sum += weights[at + i] * x[i];
    return sum;
}

// Backpropagate a row of a matrix-vector product into both operands.
static void backward(int at, const float *x, float *dx, float delta) {
    for (int i = 0; i < W; ++i) {
        grad[at + i] += delta * x[i];
        dx[i] += delta * weights[at + i];
    }
}

typedef struct {
    int token;
    float x[W], scale[W], h[W], reset[W], keep[W], candidate[W], projection[W];
} State;
static State states[T + 1];
static unsigned tokens[T + 1];
unsigned *sequence(void) { return tokens; }

// The first input is the previous token or a message boundary. The last
// partial window can reuse context without scoring those labels twice.
float accumulate(int length, int skip) {
    if (length < 1 || length > T || skip < 0 || skip >= length) return -1;
    for (int t = 0; t <= length; ++t) if (tokens[t] >= vocab) return -1;
    for (int t = 0; t < length; ++t) {
        State *s = &states[t + 1];
        float *prev = states[t].h;
        s->token = !tokens[t] ? vocab : random01() < .03f ? vocab + 1 : (int)tokens[t];
        for (int i = 0; i < W; ++i) {
            s->scale[i] = mask(.13f);
            s->x[i] = weights[s->token * W + i] * s->scale[i];
        }
        float x[R], h[R];
        for (int k = 0; k < R; ++k) {
            x[k] = weights[ib + k] + dot(input + k * W, s->x);
            h[k] = weights[rb + k] + dot(recurrent + k * W, prev);
        }
        for (int i = 0; i < W; ++i) {
            s->reset[i] = sigmoid(x[i] + h[i]);
            s->keep[i] = sigmoid(x[W + i] + h[W + i]);
            s->projection[i] = h[2 * W + i];
            s->candidate[i] = js_tanhf(x[2 * W + i] + s->reset[i] * s->projection[i]);
            s->h[i] = s->keep[i] * prev[i] + (1 - s->keep[i]) * s->candidate[i];
        }
    }

    float loss = 0, dh[W] = {0};
    for (int t = length - 1; t >= 0; --t) {
        State *s = &states[t + 1];
        float *prev = states[t].h;
        if (t >= skip) {
            float out[W], scale[W], dout[W] = {0};
            for (int i = 0; i < W; ++i) {
                scale[i] = mask(.24f);
                out[i] = s->h[i] * scale[i];
            }
            int target = tokens[t + 1];
            float peak = -1e30f, sum = 0;
            for (int j = 0; j < vocab; ++j) {
                scores[j] = weights[bias + j] + dot(j * W, out);
                if (scores[j] > peak) peak = scores[j];
            }
            loss += peak - scores[target];
            for (int j = 0; j < vocab; ++j) sum += (scores[j] = js_expf(scores[j] - peak));
            loss += js_logf(sum);
            for (int j = 0; j < vocab; ++j) {
                float delta = scores[j] / sum - (j == target);
                grad[bias + j] += delta;
                backward(j * W, out, dout, delta);
            }
            for (int i = 0; i < W; ++i) dh[i] += dout[i] * scale[i];
        }
        float gates[R], dx[W] = {0};
        for (int i = 0; i < W; ++i) {
            float r = s->reset[i], z = s->keep[i], n = s->candidate[i];
            float dn = dh[i] * (1 - z) * (1 - n * n);
            gates[i] = dn * s->projection[i] * r * (1 - r);
            gates[W + i] = dh[i] * (prev[i] - n) * z * (1 - z);
            gates[2 * W + i] = dn;
            dh[i] *= z;
        }
        for (int k = 0; k < R; ++k) {
            float a = gates[k], b = k < 2 * W ? a : a * s->reset[k - 2 * W];
            grad[ib + k] += a;
            grad[rb + k] += b;
            backward(input + k * W, s->x, dx, a);
            backward(recurrent + k * W, prev, dh, b);
        }
        for (int i = 0; i < W; ++i) grad[s->token * W + i] += dx[i] * s->scale[i];
    }
    return loss;
}

// AdamW with global norm clipping and bias correction.
void update(int count, float rate, float correct1, float correct2) {
    float norm = 0;
    for (int i = 0; i < size; ++i) norm += grad[i] * grad[i];
    float scale = 1 / __builtin_fmaxf(count, __builtin_sqrtf(norm));
    for (int i = 0; i < size; ++i) {
        float g = grad[i] * scale;
        grad[i] = 0;
        first[i] = .9f * first[i] + .1f * g;
        second[i] = .999f * second[i] + .001f * g * g;
        weights[i] -= rate * (.02f * weights[i] + first[i] * correct1 /
                             (__builtin_sqrtf(second[i] * correct2) + 1e-8f));
    }
}
