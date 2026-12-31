#include <stdint.h>
#include <string.h>
typedef struct {int temperature, used, warning; double written;} Health;
static int decodeHealth(const uint8_t *p, Health *h) {
    uint64_t lo, hi;
    memcpy(&lo,p+48,8);
    memcpy(&hi,p+56,8);
    // Both Mac architectures are little-endian. Reject empty / sentinel pages.
    int kelvin=p[1]+256*p[2];
    if (hi || (!lo && !kelvin && !p[3] && !p[5] && !p[0])) return 0;
    h->temperature=kelvin-273;
    h->used=p[5];
    h->warning=p[0];
    h->written=(double)lo*512000.;
    return 1;
}
