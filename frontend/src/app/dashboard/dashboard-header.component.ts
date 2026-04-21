import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { WorkspaceSummary } from '../workspaces/workspace.models';

@Component({
  selector: 'app-dashboard-header',
  imports: [RouterLink, MatButtonModule],
  template: `
    <header class="dashboard-header">
      <div>
        <span class="eyebrow">
          @if (workspace(); as activeWorkspace) {
            {{ activeWorkspace.name }} · {{ activeWorkspace.role }}
          } @else {
            No active workspace
          }
        </span>
        <h1>Dashboard</h1>
      </div>

      <div class="header-actions">
        @if (userName()) {
          <span class="signed-in">{{ userName() }}</span>
        }
        <a mat-stroked-button routerLink="/workspaces">Workspaces</a>
        <a mat-flat-button routerLink="/profile">Profile</a>
      </div>
    </header>
  `,
  styles: [
    `
      .dashboard-header {
        display: flex;
        justify-content: space-between;
        gap: 20px;
        align-items: center;
        margin-bottom: 22px;
      }

      h1 {
        margin: 4px 0 0;
        font-size: 2rem;
        line-height: 1.1;
      }

      .eyebrow,
      .signed-in {
        color: #64748b;
      }

      .eyebrow {
        font-size: 0.78rem;
        font-weight: 700;
        text-transform: uppercase;
      }

      .header-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 10px;
      }

      .signed-in {
        font-size: 0.9rem;
      }

      @media (max-width: 700px) {
        .dashboard-header,
        .header-actions {
          align-items: stretch;
          flex-direction: column;
        }
      }
    `
  ]
})
export class DashboardHeaderComponent {
  readonly workspace = input<WorkspaceSummary | null>(null);
  readonly userName = input<string | null>(null);
}
