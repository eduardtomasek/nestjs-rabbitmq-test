import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import basicAuth from 'express-basic-auth';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
    const app = await NestFactory.create(AppModule);

    app.enableCors({ origin: '*' });

    app.use(helmet());

    app.use(compression());

    const config = new DocumentBuilder()
        .setTitle('RabbitMQ Test API')
        .setDescription('API pro testování RabbitMQ')
        .setVersion('1.0')
        // .addBearerAuth(
        //     {
        //         type: 'http',
        //         scheme: 'bearer',
        //         bearerFormat: 'JWT',
        //         name: 'JWT',
        //         description: 'Enter JWT token',
        //         in: 'header',
        //     },
        //     'Cognito-Jwt-Auth',
        // )
        .build();

    const document = SwaggerModule.createDocument(app, config);

    const apiDocUser = process.env.API_DOC_USER;
    const apiDocPass = process.env.API_DOC_PASS;

    if (!apiDocUser || !apiDocPass) {
        throw new Error('API_DOC_USER and API_DOC_PASS environment variables must be defined');
    }

    app.use(
        '/api',
        basicAuth({
            users: { [apiDocUser]: apiDocPass },
            challenge: true,
        }),
    );

    SwaggerModule.setup('api', app, document, {
        customSiteTitle: 'Swagger Test API Docs',
        // customfavIcon: '/favicon.ico',
        swaggerOptions: {
            tagsSorter: 'alpha',
            operationsSorter: 'alpha',
            defaultModelsExpandDepth: -1,
            docExpansion: 'none',
        },
    });

    await app.listen(process.env.PORT ?? 3055);
}

void bootstrap();
