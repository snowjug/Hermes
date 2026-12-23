/* Stand-in for zyphra-textnorm (a Rust crate whose build takes a very long time on this VM): text is passed through
 * unchanged. The normaliser has no Hindi grammar, and the kit already writes numbers as words in every line's "say".
 * Used only to build zonos3-cli (kit/voice_setup.py). */
#include <stdlib.h>
#include <string.h>

#include "zyphra_textnorm.h"

struct zyphra_textnorm {
    int unused;
};

static char *copy(const char *text, size_t len) {
    char *out = (char *) malloc(len + 1);
    if (!out) abort();
    memcpy(out, text, len);
    out[len] = '\0';
    return out;
}

zyphra_textnorm *zyphra_textnorm_new(const char *tags, size_t tags_len) {
    (void) tags;
    (void) tags_len;
    return (zyphra_textnorm *) calloc(1, sizeof(zyphra_textnorm));
}
zyphra_textnorm *zyphra_textnorm_new_prepass(const char *tags, size_t tags_len) { return zyphra_textnorm_new(tags, tags_len); }
zyphra_textnorm *zyphra_textnorm_new_parity(const char *tags, size_t tags_len) { return zyphra_textnorm_new(tags, tags_len); }
void zyphra_textnorm_delete(zyphra_textnorm *tn) { free(tn); }
char *zyphra_textnorm_normalize(const zyphra_textnorm *tn, const char *text, size_t text_len, const char *language,
                                size_t language_len) {
    (void) tn;
    (void) language;
    (void) language_len;
    return copy(text, text_len);
}
char *zyphra_textnorm_collapse_line_breaks(const char *text, size_t text_len) { return copy(text, text_len); }
int zyphra_textnorm_supported(const char *language, size_t language_len) {
    (void) language;
    (void) language_len;
    return 0;
}
void zyphra_textnorm_free(char *s) { free(s); }
