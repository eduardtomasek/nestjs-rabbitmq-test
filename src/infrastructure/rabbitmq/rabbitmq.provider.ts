import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitmqService } from './rabbitmq.service';

export const rabbitMqProvider: Provider = {
    provide: 'RABBITMQ_CONNECTION',
    inject: [RabbitmqService, ConfigService],
    useFactory: async (rabbitmqService: RabbitmqService, configService: ConfigService) => {
        const url = configService.get<string>('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672');

        await rabbitmqService.connect(url);

        return rabbitmqService;
    },
};
