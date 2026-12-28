import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import { NotificationPage, NotificationPreference, NotificationPreferences } from './notification.models';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);
  private readonly isAuthenticated = toSignal(inject(AuthService).isAuthenticated$, { initialValue: false });

  private readonly unreadQuery = injectQuery(() => {
    const id = this.workspace.activeWorkspace()?.id;
    return {
      queryKey: ['notifications', id, 'unread'],
      queryFn: () => lastValueFrom(this.http.get<{ unread: number }>('/api/notifications/unread')),
      enabled: !!id && this.isAuthenticated(),
      refetchInterval: 60_000
    };
  });
  readonly unread = computed(() => this.unreadQuery.data()?.unread ?? 0);

  readonly readMutation = injectMutation(() => ({
    mutationFn: (id: string) => lastValueFrom(this.http.post<void>(`/api/notifications/${id}/read`, {}))
  }));

  readonly readAllMutation = injectMutation(() => ({
    mutationFn: () => lastValueFrom(this.http.post<void>('/api/notifications/read-all', {}))
  }));

  readonly preferenceMutation = injectMutation(() => ({
    mutationFn: ({ kind, inApp, email }: NotificationPreference) =>
      lastValueFrom(this.http.put<NotificationPreferences>(`/api/notification-preferences/${kind}`, { inApp, email }))
  }));

  list(page: number, size: number): Promise<NotificationPage> {
    return lastValueFrom(this.http.get<NotificationPage>('/api/notifications', { params: { page, size } }));
  }

  preferences(): Promise<NotificationPreferences> {
    return lastValueFrom(this.http.get<NotificationPreferences>('/api/notification-preferences'));
  }
}
