import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';

interface ApiMessage {
  message: string;
}

@Component({
  selector: 'app-role-page',
  imports: [RouterLink, MatButtonModule, MatCardModule],
  template: `
    <section class="page-shell">
      <mat-card class="panel" appearance="outlined">
        <mat-card-header>
          <mat-card-title>{{ title }}</mat-card-title>
          <mat-card-subtitle>Role-protected frontend route and backend endpoint</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          @if (messageQuery.data(); as response) {
            <p>{{ response.message }}</p>
          }

          @if (messageQuery.isError()) {
            <p class="error">Your token does not include the required Auth0 role.</p>
          }
        </mat-card-content>

        <mat-card-actions align="end">
          <a mat-flat-button routerLink="/dashboard">Back</a>
        </mat-card-actions>
      </mat-card>
    </section>
  `
})
export class RolePageComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly role = this.route.snapshot.data['role'] as string;
  readonly title = `${this.role} Area`;
  readonly messageQuery = injectQuery(() => ({
    queryKey: ['role-api', this.role],
    queryFn: () => lastValueFrom(this.http.get<ApiMessage>(`/api/${this.role.toLowerCase()}`)),
    retry: false,
    refetchOnWindowFocus: false
  }));
}
