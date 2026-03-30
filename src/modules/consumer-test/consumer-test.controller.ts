import { Controller } from '@nestjs/common';
import { ConsumerTestService } from './consumer-test.service';

@Controller('consumer-test')
export class ConsumerTestController {
    constructor(private readonly consumerTestService: ConsumerTestService) {}
}
