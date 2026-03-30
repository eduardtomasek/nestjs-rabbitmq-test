import { Inject, Injectable } from '@nestjs/common';
import { uuidv7 } from 'uuidv7';
import { RabbitMqMessageEnvelope } from '../../infrastructure/rabbitmq/interfaces/rabbitmq.interfaces';
import { RabbitmqService } from '../../infrastructure/rabbitmq/rabbitmq.service';

@Injectable()
export class ProducerTestService {
    private readonly exchange = 'game.events';
    private readonly rKeys = {
        barValue: 'bar.value',
        scoreRebuild: 'score.rebuild',
    };

    constructor(
        @Inject('RABBITMQ_CONNECTION')
        private readonly rabbitmqService: RabbitmqService,
    ) {}

    publishBarValue(nid: string, value: number): void {
        const envelope: RabbitMqMessageEnvelope<PublishBarValuePayload> = {
            messageId: uuidv7(),
            type: 'bar.value.changed',
            payload: {
                nid,
                value,
            },
        };

        this.rabbitmqService.publish(this.exchange, this.rKeys.barValue, envelope);
    }

    publishScoreRebuild(cid: string): void {
        const envelope: RabbitMqMessageEnvelope<PublishScoreRebuildPayload> = {
            messageId: uuidv7(),
            type: 'card.score.rebuild',
            payload: {
                cid,
            },
        };

        this.rabbitmqService.publish(this.exchange, this.rKeys.scoreRebuild, envelope);
    }
}

export interface PublishBarValuePayload {
    nid: string;
    value: number;
}

export interface PublishScoreRebuildPayload {
    cid: string;
}
