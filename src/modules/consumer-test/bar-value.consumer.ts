import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import * as amqp from 'amqplib';
import { RabbitMqMessageEnvelope } from '../../infrastructure/rabbitmq/interfaces/rabbitmq.interfaces';
import { RabbitmqService } from '../../infrastructure/rabbitmq/rabbitmq.service';
import { PublishBarValuePayload } from '../producer-test/producer-test.service';

@Injectable()
export class BarValueConsumer implements OnApplicationBootstrap, OnApplicationShutdown {
    private readonly exchange = 'game.events';
    private readonly queue = 'q.bar.value';
    private readonly routingKey = 'bar.value';

    private channel: amqp.Channel | null = null;

    private readonly logger = new Logger(BarValueConsumer.name);

    constructor(
        @Inject('RABBITMQ_CONNECTION')
        private readonly rabbitmqService: RabbitmqService,
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        this.channel = await this.rabbitmqService.createChannel();

        await this.channel.prefetch(1);

        await this.channel.consume(
            this.queue,
            (msg) => {
                this.handleMessage(msg).catch((err) => {
                    this.logger.error('Error handling message:', err);
                });
            },
            { noAck: false }, // manuální ack — NIKDY nepoužívej noAck: true v produkci
        );

        this.logger.log(`BarValueConsumer listening on ${this.queue}`);
    }

    async onApplicationShutdown(): Promise<void> {
        await this.channel?.close();

        this.logger.log('BarValueConsumer channel closed');
    }

    private async handleMessage(msg: amqp.Message | null): Promise<void> {
        if (!msg) {
            this.logger.warn('Received null message');
            return;
        }

        try {
            const payload = JSON.parse(msg.content.toString()) as RabbitMqMessageEnvelope<PublishBarValuePayload>;

            console.log('Received bar value change:', payload);
        } catch (err) {
            this.logger.error('Failed to parse message — nack without requeue', err);
            this.channel!.nack(msg, false, false);

            // ── nack + requeue ────────────────────────────────────────────────────
            // msg.fields.redelivered = true pokud už byla redelivery
            // Abychom předešli infinite loop: po první redelivery jde do DLQ.
            // const requeue = !msg.fields.redelivered;
            // this.channel!.nack(msg, false, requeue);

            return;
        }

        // ── ack ──────────────────────────────────────────────────────────────
        // Teprve po úspěšném zpracování řekneme RabbitMQ "hotovo".
        // Druhý argument: allUpTo — false = ack jen tuhle zprávu.
        this.channel!.ack(msg, false);

        return Promise.resolve();
    }
}
