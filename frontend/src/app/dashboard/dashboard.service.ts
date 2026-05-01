import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { DashboardSummary } from './dashboard.models';
import { WorkspaceRequestContext } from '../shared/workspace-request-context.service';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly workspaceRequestContext = inject(WorkspaceRequestContext);

  summary(month: string): Promise<DashboardSummary> {
    return lastValueFrom(
      this.http.get<DashboardSummary>('/api/dashboard/summary', {
        headers: this.workspaceRequestContext.headers(),
        params: new HttpParams().set('month', month)
      })
    );
  }
}
