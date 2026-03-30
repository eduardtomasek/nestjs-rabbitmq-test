import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RabbitMqMessageEnvelope } from './interfaces/rabbitmq.interfaces';

export type PublishOptions = {
    persistent?: boolean;
    messageId?: string;
    headers?: Record<string, unknown>;
};

@Injectable()
export class RabbitmqService implements OnApplicationBootstrap, OnApplicationShutdown {
    private readonly logger = new Logger(RabbitmqService.name);

    private connection: amqp.ChannelModel | null = null;
    // Jeden shared channel pro publish — je thread-safe pro souběžné volání
    private publishChannel: amqp.Channel | null = null;

    constructor(private readonly config: ConfigService) {}

    // ─── Lifecycle ────────────────────────────────────────────────────────────

    async onApplicationBootstrap(): Promise<void> {}

    async onApplicationShutdown(): Promise<void> {
        await this.publishChannel?.close();
        await this.connection?.close();
        this.logger.log('RabbitMQ connection closed');
    }

    // ─── Connection ───────────────────────────────────────────────────────────

    async connect(url: string): Promise<void> {
        // amqplib promise API — connect vrací Promise<Connection>
        this.connection = await amqp.connect(url);

        this.connection.on('error', (err) => {
            this.logger.error('RabbitMQ connection error', err);
        });
        this.connection.on('close', () => {
            this.logger.warn('RabbitMQ connection closed unexpectedly');
            // Zde by šel reconnect loop — pro jednoduchost vynecháno
        });

        // Shared publish channel
        this.publishChannel = await this.connection.createChannel();

        await this.assertTopology();

        this.logger.log('RabbitMQ connected');
    }

    // ─── Topology ─────────────────────────────────────────────────────────────
    //
    // Exchange:  game.events   (topic)
    //
    // Queues:
    //   q.bar.value          ← routing key: bar.value
    //   q.score.rebuild      ← routing key: score.rebuild
    //   q.dlq                  ← dead-letter pro všechny fronty výše
    //
    // Všechny fronty jsou durable — přežijí restart RabbitMQ.
    // x-dead-letter-exchange přesměruje nack'd zprávy do DLQ.

    private async assertTopology(): Promise<void> {
        const ch = this.publishChannel!;

        const EXCHANGE = 'game.events';
        const DLQ = 'q.dlq';
        const DL_EXCHANGE = 'game.dlx';

        // Dead-letter exchange + queue
        await ch.assertExchange(DL_EXCHANGE, 'direct', { durable: true });
        await ch.assertQueue(DLQ, { durable: true });
        await ch.bindQueue(DLQ, DL_EXCHANGE, '');

        // Hlavní topic exchange
        await ch.assertExchange(EXCHANGE, 'topic', { durable: true });

        const deadLetterArgs = {
            'x-dead-letter-exchange': DL_EXCHANGE,
        } as const;

        // Instantní fronta pro bar eventy — zpracovává zprávu po zprávě
        await ch.assertQueue('q.bar.value', {
            durable: true,
            arguments: deadLetterArgs,
        });
        await ch.bindQueue('q.bar.value', EXCHANGE, 'bar.value');

        // Batchovatelná fronta pro score — konzument si bere buckety
        await ch.assertQueue('q.score.rebuild', {
            durable: true,
            arguments: deadLetterArgs,
        });
        await ch.bindQueue('q.score.rebuild', EXCHANGE, 'score.rebuild');

        this.logger.log('RabbitMQ topology asserted');
    }

    // ─── Publish ──────────────────────────────────────────────────────────────

    publish(
        exchange: string,
        routingKey: string,
        payload: RabbitMqMessageEnvelope,
        options: PublishOptions = {},
    ): boolean {
        if (!this.publishChannel) throw new Error('RabbitMQ not connected');

        const buffer = Buffer.from(JSON.stringify(payload));

        // channel.publish je synchronní — vrací boolean (backpressure signal)
        // false = internal write buffer je plný, měl bys počkat na 'drain' event
        return this.publishChannel.publish(exchange, routingKey, buffer, {
            persistent: options.persistent ?? true,
            messageId: options.messageId,
            contentType: 'application/json',
            headers: options.headers,
            timestamp: Math.floor(Date.now() / 1000),
        });
    }

    // ─── Channel factory ──────────────────────────────────────────────────────
    //
    // Každý consumer dostane vlastní dedikovaný channel.
    // Channel není thread-safe pokud na něm mix-uješ publish a consume —
    // proto publish channel a consume channels jsou oddělené.

    createChannel(): Promise<amqp.Channel> {
        if (!this.connection) throw new Error('RabbitMQ not connected');
        return this.connection.createChannel();
    }
}
