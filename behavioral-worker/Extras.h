#pragma once
// Virtual board-local RTC, initialized by the sketch.
struct RTCTime{
 unsigned long seconds;
 RTCTime(unsigned long t=0):seconds(t){}
 unsigned long getUnixTime(){return seconds;}
 bool setUnixTime(unsigned long t){seconds=t;return true;}
 int getSeconds(){return seconds%60;}
 int getMinutes(){return (seconds/60)%60;}
 int getHour(){return (seconds/3600)%24;}
};
struct Clock{
 unsigned long base=0,at=0;
 bool begin(){return io(40);}
 bool setTime(RTCTime t){base=t.seconds;at=millis();return true;}
 bool getTime(RTCTime& t){t.seconds=base+(millis()-at)/1000;return true;}
};
inline Clock RTC;
enum class CanBitRate {BR_125k=125,BR_250k=250,BR_500k=500,BR_1000k=1000};
inline uint32_t CanStandardId(uint32_t id){return id&2047;}
struct CanMsg{
 uint32_t id;uint8_t data_length;uint8_t data[8];
 CanMsg(uint32_t address=0,int length=0,const uint8_t* buffer=nullptr):id(address),data_length(constrain(length,0,8)){
 for(int i=0;i<8;i++)data[i]=i<data_length&&buffer?buffer[i]:0;
 }
 uint32_t getStandardId()const{return id&2047;}
};
struct CanBus{
 bool begin(CanBitRate rate){return io(41,int(rate));}
 int write(const CanMsg& msg){
 if(msg.id>2047||msg.data_length>8)return -1;
 for(int i=0;i<msg.data_length;i++)io(42,i,msg.data[i]);
 return io(43,msg.id,msg.data_length);
 }
 int available(){return io(44);}
 CanMsg read(){
 CanMsg msg;
 msg.id=io(45);msg.data_length=io(46);
 for(int i=0;i<msg.data_length;i++)msg.data[i]=io(47,i);
 io(48);return msg;
 }
};
inline CanBus CAN;
inline void dacWrite(int pin,uint8_t data){write_pin(pin,double(data)/255);}
inline void dacDisable(int pin){pinMode(pin,INPUT);}
