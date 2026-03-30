import { Module } from '@nestjs/common';
import { BarValueConsumer } from './bar-value.consumer';
import { ConsumerTestController } from './consumer-test.controller';
import { ConsumerTestService } from './consumer-test.service';

@Module({
    controllers: [ConsumerTestController],
    providers: [ConsumerTestService, BarValueConsumer],
})
export class ConsumerTestModule {}
