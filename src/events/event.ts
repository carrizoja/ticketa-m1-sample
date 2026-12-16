export interface Event {
  id: string;
  title: string;
  description: string;
  venue: string;
  /** ISO 8601 date-time. */
  startsAt: string;
}

export type CreateEventInput = Omit<Event, 'id'>;
export type UpdateEventInput = Partial<CreateEventInput>;
