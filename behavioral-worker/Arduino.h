#pragma once
#include <stdint.h>
#include <stddef.h>

using byte = uint8_t;
using boolean = bool;
using word = uint16_t;
enum { LOW=0, HIGH=1, INPUT=0, OUTPUT=1, INPUT_PULLUP=2, INPUT_PULLDOWN=3, CHANGE=4, FALLING=5, RISING=6 };
#define HOST(name) __attribute__((import_module("env"),import_name(#name)))
extern "C" {
HOST(sleep_us) void sleep_us(uint32_t);
HOST(now_us) uint32_t now_us();
HOST(mode) void pinMode(int,int);
HOST(write_pin) void write_pin(int,double);
HOST(read_pin) double read_pin(int);
HOST(serial) void serial(int);
}
inline unsigned long millis(){return now_us()/1000;}
inline unsigned long micros(){return now_us();}
inline void delay(unsigned long n){sleep_us(n*1000);}
inline void delayMicroseconds(unsigned n){sleep_us(n);}
inline void yield(){sleep_us(1);}
extern "C" __attribute__((no_sanitize("coverage"))) void __sanitizer_cov_trace_pc(){
 static unsigned branches=0;
 if(++branches==512){branches=0;sleep_us(100);}
}
inline void digitalWrite(int p,int v){write_pin(p,v?1:0);}
inline int digitalRead(int p){return read_pin(p)>=0.5;}
inline int constrain(int v,int a,int b){return v<a?a:v>b?b:v;}
inline long map(long n,long a,long b,long x,long y){return (n-a)*(y-x)/(b-a)+x;}
inline int adcBits=10,pwmBits=8;
inline void analogReadResolution(int v){adcBits=constrain(v,1,16);}
inline void analogWriteResolution(int v){pwmBits=constrain(v,1,16);}
inline int analogRead(int p){return int(read_pin(p)*((1<<adcBits)-1)+0.5);}
inline void analogWrite(int p,int v){pinMode(p,OUTPUT); write_pin(p,double(v)/((1<<pwmBits)-1));}
inline uint8_t ledcBits[128];
inline bool ledcAttach(int pin,uint32_t,int bits){if(unsigned(pin)>=128)return false;ledcBits[pin]=constrain(bits,1,16);pinMode(pin,OUTPUT);return true;}
inline bool ledcWrite(int pin,uint32_t v){if(unsigned(pin)>=128||!ledcBits[pin])return false;write_pin(pin,double(v)/((1<<ledcBits[pin])-1));return true;}
inline void rgbLedWrite(int p,int r,int g,int b){analogWrite(p,(r+g+b)/3);}
struct Port {
 void begin(unsigned long){}
 operator bool() const{return true;}
 void print(char c){serial(c);}
 void print(const char* s){while(*s)serial(*s++);}
 void print(unsigned long v,int base=10){base=constrain(base,2,16); if(v>=unsigned(base))print(v/base,base);serial("0123456789ABCDEF"[v%base]);}
 void print(long v,int base=10){if(v<0)serial('-');print(v<0?0UL-(unsigned long)v:(unsigned long)v,base);}
 void print(int v,int base=10){print(long(v),base);}
 void print(unsigned v,int base=10){print((unsigned long)v,base);}
 void print(double v,int digits=2){if(v<0){serial('-');v=-v;} print((unsigned long)v);if(digits)serial('.');for(int i=0;i<digits&&i<8;i++){v=(v-(unsigned long)v)*10;print(int(v));}}
 void println(){serial(10);}
 template<class T> void println(T v){print(v);println();}
 template<class T> void println(T v,int n){print(v,n);println();}
};
inline Port Serial;
#include "Hardware.h"
#include "Radio.h"
#include "Extras.h"
void setup();
void loop();
extern "C" void startSketch(){
 setup();
 while(true){dispatchInterrupts();loop();sleep_us(1);}
}
