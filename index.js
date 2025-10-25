// index.js
const AWS = require('aws-sdk');
const dayjs = require('dayjs');

// Initialize AWS clients
const dynamo = new AWS.DynamoDB.DocumentClient();
const sns = new AWS.SNS();

const TENANTS_TABLE = 'Tenants';
const MESSAGES_TABLE = 'MessagesTable';

exports.handler = async (event) => {
  try {
    // 1️⃣ Fetch all tenants
    const tenants = await dynamo.scan({ TableName: TENANTS_TABLE }).promise();

    const today = dayjs();
    const threeDaysLater = today.add(3, 'day');

    for (const tenant of tenants.Items) {
      const rentDue = dayjs(tenant.rent_due_date);

      // 2️⃣ Check if rent due within 3 days
      if (rentDue.isAfter(today) && rentDue.isBefore(threeDaysLater)) {
        const message = `Dear ${tenant.name}, your rent of €${tenant.rent_amount} is due on ${tenant.rent_due_date}.`;

        // 3️⃣ Send SMS via SNS
        try {
          await sns.publish({
            Message: message,
            PhoneNumber: tenant.phone_number,
          }).promise();

          // 4️⃣ Log message result
          await dynamo.put({
            TableName: MESSAGES_TABLE,
            Item: {
              tenantId: tenant.tenantId,
              phone: tenant.phone_number,
              message,
              status: 'SENT',
              sentAt: new Date().toISOString(),
            }
          }).promise();

          console.log(`✅ SMS sent to ${tenant.phone_number}`);
        } catch (err) {
          console.error(`❌ Failed to send SMS to ${tenant.phone_number}`, err);
          await dynamo.put({
            TableName: MESSAGES_TABLE,
            Item: {
              tenantId: tenant.tenantId,
              phone: tenant.phone_number,
              message,
              status: 'FAILED',
              error: err.message,
              sentAt: new Date().toISOString(),
            }
          }).promise();
        }
      }
    }

    return { statusCode: 200, body: 'SMS check completed' };
  } catch (err) {
    console.error('Error processing tenants:', err);
    return { statusCode: 500, body: err.message };
  }
};
