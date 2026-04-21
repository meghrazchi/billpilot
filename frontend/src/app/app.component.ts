import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';

interface HealthResponse {
  status: string;
  database: string;
}

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  private readonly http = inject(HttpClient);

  readonly appName = 'BillPilot';
  health: HealthResponse | null = null;
  errorMessage = '';

  constructor() {
    this.refreshHealth();
  }

  refreshHealth(): void {
    this.errorMessage = '';
    this.http.get<HealthResponse>('/api/health').subscribe({
      next: (response) => {
        this.health = response;
      },
      error: () => {
        this.health = null;
        this.errorMessage = 'Backend is not reachable. Start backend on port 8080.';
      }
    });
  }
}
