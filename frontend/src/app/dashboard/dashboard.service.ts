import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { DashboardSummary } from './dashboard.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  summary(month: string): Promise<DashboardSummary> {
    return lastValueFrom(
      this.http.get<DashboardSummary>('/api/dashboard/summary', {
        params: new HttpParams().set('month', month)
      })
    );
  }
}
