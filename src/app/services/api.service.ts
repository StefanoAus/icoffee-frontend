import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';

export type SuccessResponse = { success: boolean; message?: string };

export type LoginResponse = {
  success: boolean;
  username: string;
  group: string;
  role: string;
  message?: string;
};

export type OrderItemSelection = { item: string; variant: string };

export type OrderDetail = {
  drink?: OrderItemSelection;
  food?: OrderItemSelection;
  legacyText?: string;
};

export type OrdersResponse = Array<{ username: string; group: string; order: OrderDetail }>;

export type UsersResponse = {
  success: boolean;
  users: Array<{ username: string; group: string; role: string }>;
};

export type GroupsResponse = {
  success: boolean;
  groups: string[];
};

export type MenuItem = { name: string; options: string[] };

export type MenuResponse = {
  success: boolean;
  drinks: MenuItem[];
  foods: MenuItem[];
};

export type PaymentTotalsRow = { username: string; count: number };

export type PaymentsResponse = {
  success: boolean;
  group: string;
  date: string;
  payer: { username: string; date: string } | null;
  totals: PaymentTotalsRow[];
  log: Array<{ date: string; username: string }>;
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly baseUrl = environment.apiBase;

  constructor(private readonly http: HttpClient) {}

  login(username: string, password: string) {
    return this.http.post<LoginResponse>(`${this.baseUrl}/login`, { username, password });
  }

  saveOrder(username: string, group: string, order: OrderDetail) {
    return this.http.post<SuccessResponse>(`${this.baseUrl}/orders`, { username, group, order });
  }

  getOrders(params: { date?: string; group: string; role: string }) {
    let httpParams = new HttpParams().set('group', params.group).set('role', params.role);
    if (params.date) {
      httpParams = httpParams.set('date', params.date);
    }
    return this.http.get<OrdersResponse>(`${this.baseUrl}/orders`, { params: httpParams });
  }

  getUsers(actorRole: string) {
    const params = new HttpParams().set('role', actorRole);
    return this.http.get<UsersResponse>(`${this.baseUrl}/users`, { params });
  }

  getGroups(actorRole: string) {
    const params = new HttpParams().set('role', actorRole);
    return this.http.get<GroupsResponse>(`${this.baseUrl}/groups`, { params });
  }

  createUser(actorRole: string, user: { username: string; password: string; group: string; role: string }) {
    return this.http.post<SuccessResponse>(`${this.baseUrl}/users`, { actorRole, user });
  }

  updateUser(actorRole: string, username: string, updates: { password?: string; group?: string; role?: string }) {
    return this.http.put<SuccessResponse>(`${this.baseUrl}/users`, { actorRole, username, updates });
  }

  deleteUser(actorRole: string, username: string) {
    return this.http.request<SuccessResponse>('DELETE', `${this.baseUrl}/users`, { body: { actorRole, username } });
  }

  createGroup(actorRole: string, name: string) {
    return this.http.post<SuccessResponse>(`${this.baseUrl}/groups`, { actorRole, name });
  }

  renameGroup(actorRole: string, oldName: string, newName: string) {
    return this.http.put<SuccessResponse>(`${this.baseUrl}/groups`, { actorRole, oldName, newName });
  }

  deleteGroup(actorRole: string, name: string) {
    return this.http.request<SuccessResponse>('DELETE', `${this.baseUrl}/groups`, { body: { actorRole, name } });
  }

  getMenu() {
    return this.http.get<MenuResponse>(`${this.baseUrl}/menu`);
  }

  createMenuItem(actorRole: string, category: 'drinks' | 'foods', item: { name: string; options: string[] }) {
    return this.http.post<SuccessResponse>(`${this.baseUrl}/menu`, { actorRole, category, name: item.name, options: item.options });
  }

  updateMenuItem(actorRole: string, category: 'drinks' | 'foods', name: string, updates: { newName?: string; options?: string[] }) {
    return this.http.put<SuccessResponse>(`${this.baseUrl}/menu`, { actorRole, category, name, updates });
  }

  deleteMenuItem(actorRole: string, category: 'drinks' | 'foods', name: string) {
    return this.http.request<SuccessResponse>('DELETE', `${this.baseUrl}/menu`, { body: { actorRole, category, name } });
  }

  getPayments(params: { group: string; role: string; username: string; date?: string }) {
    let httpParams = new HttpParams()
      .set('group', params.group)
      .set('role', params.role)
      .set('username', params.username);
    if (params.date) {
      httpParams = httpParams.set('date', params.date);
    }
    return this.http.get<PaymentsResponse>(`${this.baseUrl}/payments`, { params: httpParams });
  }

  registerPayment(payload: { group: string; role: string; payer: string; actor?: string; date?: string }) {
    const body: any = {
      group: payload.group,
      role: payload.role,
      payer: payload.payer
    };
    if (payload.actor) {
      body.actor = payload.actor;
    }
    if (payload.date) {
      body.date = payload.date;
    }
    return this.http.post<SuccessResponse>(`${this.baseUrl}/payments`, body);
  }
}
