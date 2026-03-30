import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RabbitmqModule } from './infrastructure/rabbitmq/rabbitmq.module';
import { ConsumerTestModule } from './modules/consumer-test/consumer-test.module';
import { ProducerTestModule } from './modules/producer-test/producer-test.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: ['.env.local', '.env'],
        }),
        RabbitmqModule,
        ProducerTestModule,
        ConsumerTestModule,
    ],
    controllers: [AppController],
    providers: [AppService],
})
export class AppModule {}
