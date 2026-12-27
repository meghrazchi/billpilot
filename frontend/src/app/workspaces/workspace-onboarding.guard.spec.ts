import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { firstValueFrom, of } from 'rxjs';
import { workspaceInterceptor } from './workspace.interceptor';
import { workspaceOnboardingGuard } from './workspace-onboarding.guard';
import { WorkspaceService } from './workspace.service';

const workspace = { id: 'w1', name: 'Home', role: 'OWNER', createdAt: '2026-01-01T00:00:00Z' };

describe('workspace access', () => {
  let http: HttpTestingController;
  let client: QueryClient;
  const guard = () =>
    TestBed.runInInjectionContext(() =>
      workspaceOnboardingGuard({} as ActivatedRouteSnapshot, { url: '/budgets' } as RouterStateSnapshot)
    ) as Promise<boolean | UrlTree>;

  beforeEach(() => {
    localStorage.clear();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([workspaceInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTanStackQuery(client),
        { provide: AuthService, useValue: { isAuthenticated$: of(true) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('sends people without a workspace to the welcome page and remembers where they were going', async () => {
    client.setQueryData(['workspaces'], []);
    expect(String(await guard())).toBe('/workspaces?mode=onboarding&next=%2Fbudgets');
  });

  it('lets people continue immediately after they created their first workspace', async () => {
    client.setQueryData(['workspaces'], []);
    await guard();
    client.setQueryData(['workspaces'], [workspace]);
    expect(await guard()).toBe(true);
  });

  it('stays in a new workspace, also when there already was one', async () => {
    client.setQueryData(['workspaces'], [workspace]);
    const service = TestBed.inject(WorkspaceService);
    TestBed.flushEffects();
    const created = service.createWorkspaceMutation.mutateAsync({ name: 'Studio' });
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne({ method: 'POST', url: '/api/workspaces' }).flush({ ...workspace, id: 'w2', name: 'Studio' });
    await created;
    TestBed.flushEffects();
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.flushEffects();
    expect(service.activeWorkspace()?.name).toBe('Studio');
  });

  it('names the workspace on data requests only', async () => {
    TestBed.inject(WorkspaceService).setActiveWorkspace('w1');
    const client = TestBed.inject(HttpClient);
    const calls = [firstValueFrom(client.get('/api/accounts')), firstValueFrom(client.get('/api/profile'))];
    const accounts = http.expectOne('/api/accounts');
    const profile = http.expectOne('/api/profile');
    expect(accounts.request.headers.get('X-Workspace-Id')).toBe('w1');
    expect(profile.request.headers.has('X-Workspace-Id')).toBe(false);
    accounts.flush([]);
    profile.flush({});
    await Promise.all(calls);
  });
});
