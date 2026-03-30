import { Module } from '@nestjs/common';
import { ProducerTestController } from './producer-test.controller';
import { ProducerTestService } from './producer-test.service';

@Module({
    controllers: [ProducerTestController],
    providers: [ProducerTestService],
})
export class ProducerTestModule {}
