// index.js

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { SESClient } from "@aws-sdk/client-ses";
import dayjs from "dayjs";

const REGION = "eu-north-1";

// Initialize AWS clients
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
const sns = new SNSClient({ region: REGION });
const ses = new SESClient({ region: REGION });

const ADMIN_EMAIL = "vcasharyal@gmail.com";




const TENANTS_TABLE = 'Tenants';
// const MESSAGES_TABLE = 'Messages';

export const handler = async (event) => {
  try {
    // 1️⃣ Fetch all tenants
     const tenants = await dynamo.send(new ScanCommand({ TableName: TENANTS_TABLE }));

    const today = dayjs();
    const threeDaysLater = today.add(3, 'day');

    // Collect due tenants first
    const dueTenants = tenants.Items.filter(tenant => {
      const rentDue = dayjs(tenant.rentDueDate);
      return rentDue.isAfter(today) && rentDue.isBefore(threeDaysLater) && tenant.rentStatus === 'PENDING';
    });

    console.log("📅 Due Tenants within 3 days:");
    dueTenants.forEach(t => {
      console.log(`- ${t.name} (${t.phoneNumber}) rent due: ${t.rentDueDate} rent amount: €${t.rentAmount}`);
    });


    // for (const tenant of tenants.Items) {
    //   const rentDue = dayjs(tenant.rent_due_date);

    //   // 2️⃣ Check if rent due within 3 days
    //   if (rentDue.isAfter(today) && rentDue.isBefore(threeDaysLater)) {
    //     const message = `Dear ${tenant.name}, your rent of €${tenant.rent_amount} is due on ${tenant.rent_due_date}.`;

    //     // 3️⃣ Send SMS via SNS
    //     try {
    //       await sns.publish({
    //         Message: message,
    //         PhoneNumber: tenant.phone_number,
    //       }).promise();

    //       // 4️⃣ Log message result
    //       await dynamo.put({
    //         TableName: MESSAGES_TABLE,
    //         Item: {
    //           tenantId: tenant.tenantId,
    //           phone: tenant.phone_number,
    //           message,
    //           status: 'SENT',
    //           sentAt: new Date().toISOString(),
    //         }
    //       }).promise();

    //       console.log(`✅ SMS sent to ${tenant.phone_number}`);
    //     } catch (err) {
    //       console.error(`❌ Failed to send SMS to ${tenant.phone_number}`, err);
    //       await dynamo.put({
    //         TableName: MESSAGES_TABLE,
    //         Item: {
    //           tenantId: tenant.tenantId,
    //           phone: tenant.phone_number,
    //           message,
    //           status: 'FAILED',
    //           error: err.message,
    //           sentAt: new Date().toISOString(),
    //         }
    //       }).promise();
    //     }
    //   }
    // }

    return { statusCode: 200, body: 'SMS check completed' };
  } catch (err) {
    console.error('Error processing tenants:', err);
    return { statusCode: 500, body: err.message };
  }
};

handler();
