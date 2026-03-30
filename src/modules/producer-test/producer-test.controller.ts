import { Controller, Post } from '@nestjs/common';
import nid from 'nid';
import { ProducerTestService } from './producer-test.service';

@Controller('producer-test')
export class ProducerTestController {
    constructor(private readonly producerTestService: ProducerTestService) {}

    @Post('send-bar-value')
    sendBarValue() {
        return this.producerTestService.publishBarValue(nid() as string, 42);
    }

    @Post('send-recompute')
    sendRecompute() {
        return this.producerTestService.publishScoreRebuild(nid() as string);
    }
}
