#pragma once
enum {WL_CONNECTED=3,WL_DISCONNECTED=6,WIFI_STA=1};
struct Station{
 int begin(const char* ssid,const char* password=""){return send_text(1,ssid,password);}
 int status(){return io(20);}
 bool disconnect(){return io(21);}
 const char* SSID(){return status()==WL_CONNECTED?"IoTVerse":"";}
 const char* localIP(){return status()==WL_CONNECTED?"192.0.2.10":"0.0.0.0";}
 int RSSI(){return status()==WL_CONNECTED?-45:0;}
};
inline Station WiFi;
struct WiFiClient{};
struct PubSubClient{
 using Callback=void(*)(char*,byte*,unsigned int);
 Callback callback=nullptr;
 PubSubClient(WiFiClient&){}
 PubSubClient& setServer(const char* host,int port){send_text(2,host);io(22,port);return *this;}
 PubSubClient& setCallback(Callback fn){callback=fn;return *this;}
 bool connect(const char* id){return send_text(3,id);}
 bool connected(){return io(23);}
 bool publish(const char* topic,const char* data){return send_text(4,topic,data);}
 bool subscribe(const char* topic){return send_text(5,topic);}
 bool loop(){
 char topic[129],payload[257];
 if(callback&&receive(1,topic,sizeof topic)>0){
 int n=receive(2,payload,sizeof payload);
 callback(topic,(byte*)payload,n);
 }
 return connected();
 }
};
enum {BLERead=2,BLEWriteWithoutResponse=4,BLEWrite=8,BLENotify=16};
struct BLECharacteristic{
 const char* uuid;int flags;
 BLECharacteristic(const char* id,int f,int=1):uuid(id),flags(f){}
 bool written(){return io(30);}
 byte value(){return io(31);}
 int writeValue(byte v){return io(32,v);}
 int readValue(byte& v){v=value();return 1;}
};
using BLEByteCharacteristic=BLECharacteristic;
struct BLEService{
 const char* uuid;
 BLEService(const char* id):uuid(id){}
 void addCharacteristic(BLECharacteristic& c){send_text(7,uuid,c.uuid);io(33,c.flags);}
};
struct BLEDevice{
 bool connected(){return io(34);}
 operator bool(){return connected();}
};
struct BLEClass{
 bool begin(){return io(35);}
 void setLocalName(const char* name){send_text(6,name);}
 void setAdvertisedService(BLEService& s){send_text(8,s.uuid);}
 void addService(BLEService& s){send_text(8,s.uuid);}
 bool advertise(){return io(36);}
 BLEDevice central(){return {};}
 bool connected(){return io(34);}
 void poll(){yield();}
};
inline BLEClass BLE;
struct BluetoothSerial{
 bool begin(const char* name){return send_text(9,name);}
 bool hasClient(){return io(34);}
 int available(){return io(37);}
 int read(){return io(38);}
 int write(byte v){return io(39,v);}
 void print(const char* s){while(*s)write(*s++);}
 void println(const char* s){print(s);write(10);}
};
