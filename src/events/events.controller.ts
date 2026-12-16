import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { CreateEventInput, Event, UpdateEventInput } from './event.js';
import { EventsService } from './events.service.js';

@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  findAll(): Event[] {
    return this.events.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string): Event {
    return this.events.findOne(id);
  }

  @Post()
  create(@Body() input: CreateEventInput): Event {
    return this.events.create(input);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() input: UpdateEventInput): Event {
    return this.events.update(id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): void {
    this.events.remove(id);
  }
}
