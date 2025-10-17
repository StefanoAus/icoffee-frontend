import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService, GroupsResponse, SuccessResponse, UsersResponse } from '../services/api.service';
import { Subscription, interval } from 'rxjs';
import { DataSyncService } from '../services/data-sync.service';

type ManagedUser = { username: string; group: string; role: string };

type UserPayload = { username: string; password: string; group: string; role: string };

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './admin.component.html'
})
export class AdminComponent implements OnInit, OnDestroy {
  users: ManagedUser[] = [];
  groups: string[] = [];
  roles = ['user', 'admin'];
  loading = false;
  error = '';
  success = '';

  newUser: UserPayload = { username: '', password: '', group: '', role: 'user' };
  editingUser: string | null = null;
  editData: { group: string; role: string; password: string } = { group: '', role: 'user', password: '' };
  private refreshSub?: Subscription;
  private syncSubs: Subscription[] = [];
  private readonly syncOrigin = 'AdminComponent';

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
    this.loadUsers();
    this.syncSubs.push(
      this.sync.on('users', this.syncOrigin).subscribe(() => this.loadUsers(false))
    );
    this.syncSubs.push(
      this.sync.on('groups', this.syncOrigin).subscribe(() => this.loadGroups(false))
    );
    this.refreshSub = interval(10000).subscribe(() => {
      this.loadUsers(false);
      this.loadGroups(false);
    });
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.syncSubs.forEach(sub => sub.unsubscribe());
  }

  loadUsers(showLoader = true): void {
    if (showLoader) {
      this.loading = true;
    }
    this.error = '';
    this.api.getUsers('admin').subscribe({
      next: (res: UsersResponse) => {
        this.users = res.users;
        this.loading = false;
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante il caricamento degli utenti');
        this.loading = false;
      }
    });
  }

  loadGroups(showLoader = true): void {
    if (showLoader) {
      this.loading = true;
    }
    this.api.getGroups('admin').subscribe({
      next: (res: GroupsResponse) => {
        this.groups = res.groups ?? [];
        this.ensureGroupSelections();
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

  ensureGroupSelections(): void {
    if (this.groups.length === 0) {
      this.newUser.group = '';
      if (this.editingUser) {
        this.editData.group = '';
      }
      return;
    }

    if (!this.groups.includes(this.newUser.group)) {
      this.newUser.group = this.groups[0];
    }

    if (this.editingUser && !this.groups.includes(this.editData.group)) {
      this.editData.group = this.groups[0];
    }
  }

  resetNewUser(): void {
    this.newUser = { username: '', password: '', group: this.groups[0] ?? '', role: 'user' };
  }

  addUser(): void {
    this.error = '';
    this.success = '';
    if (this.groups.length === 0) {
      this.error = 'Crea almeno un gruppo prima di aggiungere utenti';
      return;
    }
    const payload: UserPayload = { ...this.newUser, username: this.newUser.username.trim(), group: this.newUser.group.trim() };
    if (!payload.username || !payload.password || !payload.group) {
      this.error = 'Compila tutti i campi per creare un nuovo utente';
      return;
    }
    this.api.createUser('admin', payload).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Utente ${payload.username} creato con successo`;
        this.resetNewUser();
        this.loadUsers();
        this.sync.emit('users', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, "Errore durante la creazione dell'utente");
      }
    });
  }

  startEdit(user: ManagedUser): void {
    this.editingUser = user.username;
    const group = this.groups.includes(user.group) ? user.group : (this.groups[0] ?? '');
    this.editData = { group, role: user.role, password: '' };
    this.success = '';
    this.error = '';
  }

  cancelEdit(): void {
    this.editingUser = null;
    this.editData = { group: '', role: 'user', password: '' };
  }

  saveEdit(): void {
    if (!this.editingUser) return;
    const updates: { group?: string; role?: string; password?: string } = {};
    const trimmedGroup = this.editData.group.trim();
    if (!trimmedGroup) {
      this.error = 'Seleziona un gruppo valido';
      return;
    }
    updates.group = trimmedGroup;
    updates.role = this.editData.role;
    if (this.editData.password.trim()) {
      updates.password = this.editData.password.trim();
    }
    this.api.updateUser('admin', this.editingUser, updates).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Dati di ${this.editingUser} aggiornati`;
        this.editingUser = null;
        this.editData = { group: '', role: 'user', password: '' };
        this.loadUsers();
        this.sync.emit('users', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante il salvataggio delle modifiche');
      }
    });
  }

  deleteUser(username: string): void {
    if (!confirm(`Vuoi eliminare l'utente ${username}?`)) {
      return;
    }
    this.error = '';
    this.success = '';
    this.api.deleteUser('admin', username).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Utente ${username} eliminato`;
        this.loadUsers();
        this.sync.emit('users', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, "Errore durante l'eliminazione");
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  goToMenu(): void {
    this.router.navigate(['/admin/menu']);
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    const payload = (err?.error ?? {}) as { message?: string };
    return payload.message ?? fallback;
  }
}
