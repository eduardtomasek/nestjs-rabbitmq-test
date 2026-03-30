import { Inject, Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  constructor(
    @Inject('RABBITMQ_CONNECTION') private readonly rabbitMqConnection: any,
  ) {}

  getHello(): string {
    return 'Hello World!';
  }
}
