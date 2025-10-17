import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { filter, map } from 'rxjs/operators';

export type ResourceType = 'users' | 'groups' | 'menu' | 'orders' | 'payments';

type SyncEvent = { resource: ResourceType; origin?: string };

@Injectable({ providedIn: 'root' })
export class DataSyncService {
  private readonly events$ = new Subject<SyncEvent>();

  emit(resource: ResourceType, origin?: string): void {
    this.events$.next({ resource, origin });
  }

  on(resource: ResourceType, origin?: string): Observable<void> {
    return this.events$.asObservable().pipe(
      filter(event => event.resource === resource && event.origin !== origin),
      map(() => void 0)
    );
  }
}
