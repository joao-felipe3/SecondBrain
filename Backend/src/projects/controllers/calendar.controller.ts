import { Controller, Get, Query } from '@nestjs/common';
import { CalendarWave, CalendarWavesService } from '../services/calendar/calendar-waves.service';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarWaves: CalendarWavesService) {}

  /** Ondas de todos os projetos que cruzam o período (ex.: `?from=2026-12-01&to=2027-01-10`). */
  @Get('waves')
  waves(@Query('from') from: string, @Query('to') to: string): Promise<CalendarWave[]> {
    return this.calendarWaves.list(from, to);
  }
}
