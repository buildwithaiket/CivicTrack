export type Role = "citizen" | "officer" | "admin";
export type ComplaintStatus = "Pending Review" | "Rejected" | "Assigned" | "In Progress" | "Resolved" | "Reopened" | "Closed";
export interface User { id: string; name: string; email: string; role: Role; department_id?: string | null; department_name?: string | null; }
export interface Complaint {
  id: string; reference: string; citizen_id: string; citizen_name?: string;
  category_id: string; category_name?: string; department_id?: string | null;
  department_name?: string | null; assigned_officer_id?: string | null;
  title: string; description: string; location: string; priority: string;
  status: ComplaintStatus; resolution_note?: string | null; created_at: string; updated_at: string;
}
export interface Department { id: string; name: string; description?: string; }
export interface Category { id: string; name: string; icon: string; }
export interface Stats { total: number; pending: number; inProgress: number; resolved: number; rejected: number; }