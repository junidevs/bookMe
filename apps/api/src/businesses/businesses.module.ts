import { Module } from '@nestjs/common';
import { BusinessesController } from './businesses.controller.ts';
import { BusinessesService } from './businesses.service.ts';

@Module({
  controllers: [BusinessesController],
  providers: [BusinessesService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
