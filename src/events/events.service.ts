import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CreateEventInput, Event, UpdateEventInput } from './event.js';

// In-memory store: a Map keeps insertion order, so listing returns events
// in creation order. Everything is lost on restart until M3 adds Postgres.
@Injectable()
export class EventsService {
  private readonly events = new Map<string, Event>();

  findAll(): Event[] {
    return [...this.events.values()];
  }

  findOne(id: string): Event {
    const event = this.events.get(id);
    if (!event) throw new NotFoundException(`Event ${id} not found`);
    return event;
  }

  create(input: CreateEventInput): Event {
    const event: Event = {
      id: randomUUID(),
      title: input.title,
      description: input.description,
      venue: input.venue,
      startsAt: input.startsAt,
    };
    this.events.set(event.id, event);
    return event;
  }

  update(id: string, input: UpdateEventInput): Event {
    const current = this.findOne(id);
    const updated: Event = {
      ...current,
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.venue !== undefined && { venue: input.venue }),
      ...(input.startsAt !== undefined && { startsAt: input.startsAt }),
    };
    this.events.set(id, updated);
    return updated;
  }

  remove(id: string): void {
    this.findOne(id);
    this.events.delete(id);
  }
}
