#include <assert.h>
#include "../smart.h"
int main(void){
    uint8_t data[512]={0};
    Health h;
    assert(!decodeHealth(data,&h));
    data[0]=1;data[1]=52;data[2]=1;data[5]=9;data[48]=1;data[49]=1;
    assert(decodeHealth(data,&h));
    assert(h.temperature==35 && h.used==9 && h.warning==1 && h.written==257.*512000);
    data[56]=1;
    assert(!decodeHealth(data,&h));
}
