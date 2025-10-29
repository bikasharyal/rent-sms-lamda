// index.js

import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { SESClient } from "@aws-sdk/client-ses";
import dayjs from "dayjs";

const REGION = "eu-north-1";

// Initialize AWS clients
const dynamo = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: REGION })
);
const sns = new SNSClient({ region: REGION });
const ses = new SESClient({ region: REGION });

const ADMIN_EMAIL = "vcasharyal@gmail.com";

const TENANTS_TABLE = "Tenants";
const MESSAGES_TABLE = "Messages";

export const handler = async (event) => {
  try {
    // 1️⃣ Fetch all tenants
    const tenants = await dynamo.send(
      new ScanCommand({ TableName: TENANTS_TABLE })
    );

    const today = dayjs();
    const threeDaysLater = today.add(3, "day");

    // Collect due tenants first
    const dueTenants = tenants.Items.filter((tenant) => {
      const rentDue = dayjs(tenant.rentDueDate);
      return (
        rentDue.isAfter(today) &&
        rentDue.isBefore(threeDaysLater) &&
        tenant.rentStatus === "PENDING"
      );
    });

    // console.log("📅 Due Tenants within 3 days:");
    // dueTenants.forEach(t => {
    //   console.log(`Dear ${t.name} (${t.phoneNumber}), your rent is due on: ${t.rentDueDate}, rent amount: €${t.rentAmount}. Please prepare to pay on time. \n-BnBGroup`);
    // });

    for (const tenant of dueTenants) {
      const rentDue = dayjs(tenant.rentDueDate);

      const message = `Dear ${tenant.name}, your rent of €${tenant.rentAmount} is due on ${tenant.rentDueDate}. Please be prepared to pay on time. \n-BnBGroup`;
      console.log("message:", message);
      // 3️⃣ Send SMS via SNS
      try {
        // 1️⃣ Send SMS via SNS
        // await sns.send(
        //   new PublishCommand({
        //     Message: message,
        //     PhoneNumber: tenant.phoneNumber,
        //   })
        // );

        // 2️⃣ Log success to DynamoDB
        await dynamo.send(
          new PutItemCommand({
            TableName: MESSAGES_TABLE,
            Item: {
              messageId: { S: `MSG-${Date.now()}` }, // 👈 add this line
              tenantId: { S: tenant.tenantId },
              phone: { S: tenant.phoneNumber },
              message: { S: message },
              status: { S: "SENT" },
              timeStamp: { S: new Date().toISOString() },
            },
          })
        );

        console.log(`✅ SMS sent to ${tenant.phoneNumber}`);
      } catch (err) {
        console.error(`❌ Failed to send SMS to ${tenant.phoneNumber}`, err);

        // 3️⃣ Log failure to DynamoDB
        await dynamo.send(
          new PutItemCommand({
            TableName: MESSAGES_TABLE,
            Item: {
              messageId: { S: `MSG-${Date.now()}` }, // 👈 same fix
              tenantId: { S: tenant.tenantId },
              phone: { S: tenant.phoneNumber },
              message: { S: message },
              status: { S: "FAILED" },
              error: { S: err.message || "Unknown error" },
              timeStamp: { S: new Date().toISOString() },
            },
          })
        );
      }
    }
    return { statusCode: 200, body: "SMS check completed" };
  } catch (err) {
    console.error("Error processing tenants:", err);
    return { statusCode: 500, body: err.message };
  }
};

handler();
