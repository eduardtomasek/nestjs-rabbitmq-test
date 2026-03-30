// infrastructure/rabbitmq/rabbitmq.module.ts
import { Global, Module } from '@nestjs/common';
import { rabbitMqProvider } from './rabbitmq.provider';
import { RabbitmqService } from './rabbitmq.service';

@Global()
@Module({
    providers: [RabbitmqService, rabbitMqProvider],
    exports: [rabbitMqProvider],
})
export class RabbitmqModule {}
