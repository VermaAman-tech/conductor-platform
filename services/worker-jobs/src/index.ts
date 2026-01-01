import amqp from 'amqplib';
import dotenv from 'dotenv';
import { prisma } from '@conductor/database';

dotenv.config({ path: '../../.env' });

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://conductor:conductor_dev_pass@localhost:5672';
const QUEUE_NAME = 'conductor-jobs';

// ============================================
// JOB HANDLERS
// ============================================

interface JobPayload {
    type: string;
    data: any;
    jobId?: string;
}

/**
 * Handle different job types
 */
async function processJob(payload: JobPayload): Promise<any> {
    console.log(`🔨 Processing job: ${payload.type}`);

    switch (payload.type) {
        case 'email_send':
            return await handleEmailSend(payload.data);

        case 'file_transcode':
            return await handleFileTranscode(payload.data);

        case 'notification_send':
            return await handleNotificationSend(payload.data);

        case 'analytics_process':
            return await handleAnalyticsProcess(payload.data);

        default:
            throw new Error(`Unknown job type: ${payload.type}`);
    }
}

/**
 * Email sending handler (mock implementation)
 */
async function handleEmailSend(data: any): Promise<any> {
    console.log(`📧 Sending email to: ${data.to}`);

    // TODO: Integrate with email service (SendGrid, SES, etc.)
    await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate work

    return {
        success: true,
        messageId: `msg_${Date.now()}`
    };
}

/**
 * File transcoding handler (mock implementation)
 */
async function handleFileTranscode(data: any): Promise<any> {
    console.log(`🎬 Transcoding file: ${data.fileId}`);

    // TODO: Integrate with transcoding service (FFmpeg, AWS MediaConvert, etc.)
    await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate work

    return {
        success: true,
        outputUrl: `https://cdn.example.com/transcoded/${data.fileId}.mp4`
    };
}

/**
 * Notification sending handler
 */
async function handleNotificationSend(data: any): Promise<any> {
    console.log(`🔔 Sending notification to user: ${data.userId}`);

    // TODO: Integrate with push notification service (FCM, OneSignal, etc.)
    await new Promise(resolve => setTimeout(resolve, 500));

    return {
        success: true,
        notificationId: `notif_${Date.now()}`
    };
}

/**
 * Analytics processing handler
 */
async function handleAnalyticsProcess(data: any): Promise<any> {
    console.log(`📊 Processing analytics event: ${data.eventType}`);

    // Store event in database
    await prisma.event.create({
        data: {
            type: data.eventType,
            userId: data.userId,
            payload: data.payload || {}
        }
    });

    return {
        success: true
    };
}

// ============================================
// RABBITMQ WORKER
// ============================================

async function startWorker() {
    try {
        console.log('🐰 Connecting to RabbitMQ...');

        // Connect to RabbitMQ
        const connection = await amqp.connect(RABBITMQ_URL);
        const channel = await connection.createChannel();

        // Assert queue exists
        await channel.assertQueue(QUEUE_NAME, {
            durable: true
        });

        // Set prefetch to 1 (only process one message at a time)
        channel.prefetch(1);

        console.log(`✅ Worker connected to RabbitMQ`);
        console.log(`👂 Listening for jobs on queue: ${QUEUE_NAME}`);

        // Consume messages
        channel.consume(QUEUE_NAME, async (msg) => {
            if (!msg) return;

            try {
                const payload: JobPayload = JSON.parse(msg.content.toString());
                console.log(`\n📦 Received job: ${payload.type} (ID: ${payload.jobId || 'N/A'})`);

                // Update job status to processing (if jobId exists)
                if (payload.jobId) {
                    await prisma.job.update({
                        where: { id: payload.jobId },
                        data: {
                            status: 'processing',
                            attempts: { increment: 1 }
                        }
                    });
                }

                // Process the job
                const result = await processJob(payload);

                // Update job status to completed
                if (payload.jobId) {
                    await prisma.job.update({
                        where: { id: payload.jobId },
                        data: {
                            status: 'completed',
                            result,
                            completedAt: new Date()
                        }
                    });
                }

                console.log(`✅ Job completed: ${payload.type}`);

                // Acknowledge the message
                channel.ack(msg);

            } catch (error: any) {
                console.error(`❌ Job failed:`, error.message);

                // Try to update job status to failed
                try {
                    const payload: JobPayload = JSON.parse(msg.content.toString());

                    if (payload.jobId) {
                        const job = await prisma.job.findUnique({
                            where: { id: payload.jobId }
                        });

                        if (job && job.attempts < job.maxAttempts) {
                            // Retry job
                            console.log(`🔄 Retrying job (attempt ${job.attempts + 1}/${job.maxAttempts})`);
                            channel.nack(msg, false, true);
                        } else {
                            // Mark as failed
                            await prisma.job.update({
                                where: { id: payload.jobId },
                                data: {
                                    status: 'failed',
                                    error: error.message
                                }
                            });
                            channel.ack(msg);
                        }
                    } else {
                        // No job tracking, just reject
                        channel.nack(msg, false, false);
                    }
                } catch (updateError) {
                    console.error('Failed to update job status:', updateError);
                    channel.nack(msg, false, false);
                }
            }
        });

        // Handle graceful shutdown
        process.on('SIGINT', async () => {
            console.log('\n🛑 Shutting down worker...');
            await channel.close();
            await connection.close();
            process.exit(0);
        });

    } catch (error) {
        console.error('❌ Worker startup failed:', error);
        process.exit(1);
    }
}

// ============================================
// START WORKER
// ============================================

startWorker();
