import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';

interface HealthResponse {
  status: string;
  database: string;
}

@Component({
  selector: 'app-root',
  imports: [MatButtonModule, MatCardModule, MatProgressSpinnerModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  private readonly http = inject(HttpClient);

  readonly appName = 'BillPilot';
  readonly healthQuery = injectQuery(() => ({
    queryKey: ['health'],
    queryFn: () => lastValueFrom(this.http.get<HealthResponse>('/api/health')),
    retry: 1,
    refetchOnWindowFocus: false
  }));

  refreshHealth(): void {
    this.healthQuery.refetch();
  }
}
