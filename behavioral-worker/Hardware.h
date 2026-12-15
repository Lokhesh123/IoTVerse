#pragma once
extern "C" {
HOST(io) int io(int op,int a=0,int b=0,int c=0);
HOST(send_text) int send_text(int op,const char* a,const char* b="");
HOST(receive) int receive(int op,char* data,int capacity);
}
struct TwoWire {
 int remaining=0;
 bool begin(){return true;}
 void beginTransmission(int addr){io(1,addr);}
 int write(uint8_t x){return io(2,x);}
 int write(const uint8_t* p,int n){int i=0;while(i<n&&write(p[i]))i++;return i;}
 int endTransmission(bool=true){return io(3);}
 int requestFrom(int addr,int n,bool=true){return remaining=io(4,addr,n);}
 int available(){return remaining;}
 int read(){if(!remaining)return -1;return io(5,--remaining);}
};
inline TwoWire Wire;
enum {MSBFIRST=1,LSBFIRST=0,SPI_MODE0=0,SPI_MODE1,SPI_MODE2,SPI_MODE3};
struct SPISettings{SPISettings(unsigned long,int,int){}};
struct SPIClass {
 void begin(){}
 void beginTransaction(SPISettings){}
 void endTransaction(){}
 uint8_t transfer(uint8_t x){return io(6,x);}
 void transfer16(uint16_t v){transfer(v>>8);transfer(v);}
};
inline SPIClass SPI;
struct Servo{
 int p=-1;
 int attach(int n){pinMode(p=n,OUTPUT);return 1;}
 void write(int angle){io(7,p,constrain(angle,0,180));}
 void writeMicroseconds(int us){write(map(us,544,2400,0,180));}
 void detach(){io(7,p,-1);p=-1;}
};
inline void tone(int p,unsigned hz,unsigned long ms=0){io(8,p,hz,ms);}
inline void noTone(int p){io(8,p,0);}
inline unsigned long pulseIn(int p,int level,unsigned long timeout=1000000){int us=io(9,p,level);if(us<=0||unsigned(us)>timeout){delayMicroseconds(timeout);return 0;}delayMicroseconds(us);return us;}
struct ArduinoLEDMatrix{
 bool begin(){return io(10);}
 void loadFrame(const uint32_t* data){for(int i=0;i<96;i++)io(11,i,(data[i/32]>>(31-i%32))&1);}
 void renderBitmap(const uint8_t data[][12],int rows,int cols){for(int i=0;i<96;i++)io(11,i,i/12<rows&&i%12<cols&&data[i/12][i%12]);}
 void clear(){for(int i=0;i<96;i++)io(11,i,0);}
};
enum {DHT11=11,DHT22=22};
struct DHT{
 int p;
 DHT(int pin,int):p(pin){}
 void begin(){}
 float readTemperature(bool f=false){float c=io(12,p)/10.0f;return f?c*1.8f+32:c;}
 float readHumidity(){return io(13,p);}
};
#define digitalPinToInterrupt(p) (p)
inline void (*handlers[80])();
inline void attachInterrupt(int p,void(*handler)(),int edge){if(unsigned(p)<80){handlers[p]=handler;io(14,p,edge);}}
inline void detachInterrupt(int p){if(unsigned(p)<80){handlers[p]=nullptr;io(14,p,0);}}
inline void dispatchInterrupts(){int p;while((p=io(15))>=0)if(p<80&&handlers[p])handlers[p]();}
