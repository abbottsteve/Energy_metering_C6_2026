#Python code to sunscribe to the mqtt topic and decode the message

import paho.mqtt.client as mqtt
import json
import time
import datetime
import csv
import os
import base64

# MQTT Settings
MQTT_Broker = "eu1.cloud.thethings.network"
MQTT_Port = 1883
MQTT_User = "abb-app@ttn"
MQTT_Password = "NNSXS.S3RDC5EAEZFNDQKTF45QRK5Y7PYW6VHGIGCWSYA.GLWPNTXPVZLBKM7SIN5PUXUA44DM7DEC5PVFE3ZMZAOI2JJYURGQ"
Keep_Alive_Interval = 60
MQTT_Topic = "v3/abb-app@ttn/devices/eui-70b3d57ed00654ee/up"


#Subscribe to all Sensors at Base Topic
def on_connect(client, userdata, flags, rc):
    if rc!=0:
        pass
        print("Unable to connect to MQTT Broker...")
    else:
        print("Connected with MQTT Broker: " + str(MQTT_Broker))
    client.subscribe(MQTT_Topic, 0)

def on_message(client, userdata, msg):
    # print("MQTT Data Received...")
    # print("MQTT Topic: " + msg.topic)
    # print("Data: " + str(msg.payload))
    Decode(msg.payload)

def Decode(msg):
    try:
        #Decode JSON data
        data = json.loads(msg)
        payl = bytes((data["uplink_message"]["frm_payload"]), 'utf-8')
        dev_id =str(data["end_device_ids"]["dev_eui"])

        payl_cov= base64.b64decode(payl).decode('utf-8')
        energy_data = payl_cov.split(',')
        Meter_data = [ 
            {'Meter_ID': dev_id,
            'Frequency': round(int(energy_data[0])/100),
            'Voltage': round(int(energy_data[1])/100),
            'Current': int(energy_data[2])/1000,
            'ActivePower': int(energy_data[3])/1000,
            'ReactivePower': int(energy_data[4])/1000,
            'ApparentPower': int(energy_data[5])/1000,
            'PowerFactor': round(int(energy_data[6])/1000),
            'ActiveEnergy': int(energy_data[7])/100,
            'ReactiveEnergy': int(energy_data[8])/100,
            'TimeStamp': datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")}]

        Save_to_CSV(Meter_data)
    except Exception as e:
        return

def Save_to_CSV(data):
    print("Meter Data: ", data)
    fields = ['Meter_ID','Frequency','Voltage','Current','ActivePower','ReactivePower','ApparentPower','PowerFactor','ActiveEnergy','ReactiveEnergy','TimeStamp']
    filename = "Energy_Meter_Data.csv"
 
    with open(filename, 'a') as csvfile:        
        writer = csv.DictWriter(csvfile, fieldnames=fields)
        if os.stat('Energy_Meter_Data.csv').st_size == 0:
            writer.writeheader()
        writer.writerows(data)

    # with open('Energy_Meter_Data.csv', mode='a') as csv_file:
        
    #     print("Meter Data: ", data)
    #     writer = csv.DictWriter(csv_file, fieldnames=fields)
    #     # if os.stat('Energy_Meter_Data.csv').st_size == 0:
    #     writer.writeheader()
    #     writer.writerow(data)
    #     print("Meter Data: ", data)

    #     # csv_file.close()

        

client = mqtt.Client()
client.on_connect = on_connect
client.on_message = on_message
client.username_pw_set(MQTT_User, MQTT_Password)
client.connect(MQTT_Broker, int(MQTT_Port), int(Keep_Alive_Interval))
client.loop_forever()