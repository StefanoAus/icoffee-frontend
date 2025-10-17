import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService, GroupsResponse, SuccessResponse } from '../services/api.service';
import { Subscription, interval } from 'rxjs';
import { DataSyncService } from '../services/data-sync.service';

@Component({
  selector: 'app-group-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './group-admin.component.html'
})
export class GroupAdminComponent implements OnInit, OnDestroy {
  groups: string[] = [];
  loading = false;
  error = '';
  success = '';

  newGroupName = '';
  editingGroup: string | null = null;
  renameGroupName = '';
  private refreshSub?: Subscription;
  private syncSubs: Subscription[] = [];
  private readonly syncOrigin = 'GroupAdminComponent';

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly sync: DataSyncService
  ) {}

  ngOnInit(): void {
    const stored = localStorage.getItem('user');
    if (!stored) {
      this.router.navigate(['/login']);
      return;
    }
    const parsed = JSON.parse(stored);
    if (parsed.role !== 'admin') {
      this.router.navigate(['/dashboard']);
      return;
    }
    this.loadGroups();
    this.syncSubs.push(
      this.sync.on('groups', this.syncOrigin).subscribe(() => this.loadGroups(false))
    );
    this.refreshSub = interval(10000).subscribe(() => {
      this.loadGroups(false);
    });
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.syncSubs.forEach(sub => sub.unsubscribe());
  }

  loadGroups(showLoader = true): void {
    if (showLoader) {
      this.loading = true;
    }
    this.error = '';
    this.api.getGroups('admin').subscribe({
      next: (res: GroupsResponse) => {
        this.groups = res.groups ?? [];
        if (showLoader) {
          this.loading = false;
        }
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante il caricamento dei gruppi');
        if (showLoader) {
          this.loading = false;
        }
      }
    });
  }

  addGroup(): void {
    this.error = '';
    this.success = '';
    const name = this.newGroupName.trim();
    if (!name) {
      this.error = 'Inserisci un nome per il nuovo gruppo';
      return;
    }
    this.api.createGroup('admin', name).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Gruppo ${name} creato con successo`;
        this.newGroupName = '';
        this.loadGroups();
        this.sync.emit('groups', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante la creazione del gruppo');
      }
    });
  }

  startEdit(name: string): void {
    this.editingGroup = name;
    this.renameGroupName = name;
    this.success = '';
    this.error = '';
  }

  cancelEdit(): void {
    this.editingGroup = null;
    this.renameGroupName = '';
  }

  saveEdit(): void {
    if (!this.editingGroup) {
      return;
    }
    const trimmed = this.renameGroupName.trim();
    if (!trimmed) {
      this.error = 'Inserisci un nome valido per il gruppo';
      return;
    }
    this.api.renameGroup('admin', this.editingGroup, trimmed).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Gruppo ${this.editingGroup} rinominato in ${trimmed}`;
        this.editingGroup = null;
        this.renameGroupName = '';
        this.loadGroups();
        this.sync.emit('groups', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante la modifica del gruppo');
      }
    });
  }

  deleteGroup(name: string): void {
    if (!confirm(`Vuoi eliminare il gruppo ${name}?`)) {
      return;
    }
    this.error = '';
    this.success = '';
    this.api.deleteGroup('admin', name).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Gruppo ${name} eliminato`;
        this.loadGroups();
        this.sync.emit('groups', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, "Errore durante l'eliminazione del gruppo");
      }
    });
  }

  goToUsers(): void {
    this.router.navigate(['/admin']);
  }

  goToMenu(): void {
    this.router.navigate(['/admin/menu']);
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    const payload = (err?.error ?? {}) as { message?: string };
    return payload.message ?? fallback;
  }
}
