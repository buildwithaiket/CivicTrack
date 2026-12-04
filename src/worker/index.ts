interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
interface D1Database { prepare(sql: string): D1PreparedStatement; }
interface Fetcher { fetch(request: Request): Promise<Response>; }
interface Env { DB: D1Database; ASSETS: Fetcher; }
type Role = "citizen" | "officer" | "admin";
interface SessionUser { id: string; name: string; email: string; role: Role; department_id: string | null; department_name?: string; }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const fail = (message: string, status = 400) => json({ error: message }, status);
const uid = () => crypto.randomUUID();
const cookie = (value: string, maxAge: number) => `civictrack_session=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
async function currentUser(request: Request, env: Env): Promise<SessionUser | null> {
  const token = request.headers.get("Cookie")?.match(/civictrack_session=([^;]+)/)?.[1];
  if (!token) return null;
  return await env.DB.prepare("SELECT u.id,u.name,u.email,u.role,u.department_id,d.name AS department_name FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN departments d ON d.id=u.department_id WHERE s.id=? AND s.expires_at > datetime('now')").bind(token).first<SessionUser>();
}
const requireRole = (user: SessionUser | null, roles: Role[]) => !!user && roles.includes(user.role);
async function logUpdate(env: Env, complaintId: string, actorId: string, status: string, note: string) {
  await env.DB.prepare("INSERT INTO complaint_updates (id,complaint_id,actor_id,status,note) VALUES (?,?,?,?,?)").bind(uid(), complaintId, actorId, status, note).run();
  await env.DB.prepare("UPDATE complaints SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status, complaintId).run();
}
async function api(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (path === "/api/health") return json({ ok: true, app: "CivicTrack", version: "1.0.0" });
  if (path === "/api/auth/register" && method === "POST") {
    const body = await request.json() as { name?: string; email?: string; password?: string };
    if (!body.name?.trim() || !body.email?.includes("@") || !body.password || body.password.length < 6) return fail("Enter a name, valid email and password of at least 6 characters.");
    const exists = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(body.email.trim()).first();
    if (exists) return fail("An account with this email already exists.", 409);
    const id = uid();
    await env.DB.prepare("INSERT INTO users (id,name,email,password,role) VALUES (?,?,?,?, 'citizen')").bind(id, body.name.trim(), body.email.trim().toLowerCase(), body.password).run();
    const session = uid();
    await env.DB.prepare("INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,datetime('now','+7 days'))").bind(session,id).run();
    return new Response(JSON.stringify({ user: { id, name: body.name.trim(), email: body.email.trim(), role: "citizen" } }), { headers: { "content-type":"application/json", "set-cookie":cookie(session,604800) } });
  }
  if (path === "/api/auth/login" && method === "POST") {
    const body = await request.json() as { email?: string; password?: string };
    const user = await env.DB.prepare("SELECT id,name,email,password,role,department_id FROM users WHERE email=?").bind((body.email || "").trim().toLowerCase()).first<SessionUser & {password:string}>();
    if (!user || user.password !== body.password) return fail("Email or password is incorrect.", 401);
    const session = uid();
    await env.DB.prepare("INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,datetime('now','+7 days'))").bind(session,user.id).run();
    const { password: _password, ...safeUser } = user;
    return new Response(JSON.stringify({ user: safeUser }), { headers: { "content-type":"application/json", "set-cookie":cookie(session,604800) } });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const token = request.headers.get("Cookie")?.match(/civictrack_session=([^;]+)/)?.[1];
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(token).run();
    return new Response(JSON.stringify({ ok:true }), { headers: { "content-type":"application/json", "set-cookie":cookie("",0) } });
  }
  const user = await currentUser(request, env);
  if (path === "/api/auth/me") return user ? json({user}) : fail("Not signed in.",401);
  if (path === "/api/public/stats") {
    const row = await env.DB.prepare("SELECT COUNT(*) total, SUM(status='Pending Review') pending, SUM(status='In Progress') inProgress, SUM(status='Resolved') resolved FROM complaints").first<Record<string,number>>();
    return json(row || {total:0,pending:0,inProgress:0,resolved:0});
  }
  if (path === "/api/categories") return json({categories: await env.DB.prepare("SELECT id,name,icon FROM categories WHERE is_active=1 ORDER BY name").all()});
  if (path === "/api/departments") return json({departments: await env.DB.prepare("SELECT id,name,description FROM departments WHERE is_active=1 ORDER BY name").all()});
  if (!user) return fail("Please sign in to continue.",401);
  if (path === "/api/complaints" && method === "GET") {
    let query = "SELECT c.*,u.name AS citizen_name,cat.name AS category_name,d.name AS department_name FROM complaints c JOIN users u ON u.id=c.citizen_id JOIN categories cat ON cat.id=c.category_id LEFT JOIN departments d ON d.id=c.department_id";
    const params: string[] = [];
    if (user.role === "citizen") { query += " WHERE c.citizen_id=?"; params.push(user.id); }
    if (user.role === "officer") { query += " WHERE c.department_id=?"; params.push(user.department_id || ""); }
    query += " ORDER BY c.created_at DESC";
    return json({complaints: await env.DB.prepare(query).bind(...params).all()});
  }
  if (path === "/api/complaints" && method === "POST" && user.role === "citizen") {
    const body = await request.json() as {title?:string;description?:string;category_id?:string;location?:string;priority?:string};
    if (!body.title?.trim() || !body.description?.trim() || !body.category_id || !body.location?.trim()) return fail("Please complete all required complaint fields.");
    const id=uid(), reference=`CT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    await env.DB.prepare("INSERT INTO complaints (id,reference,citizen_id,category_id,title,description,location,priority,status) VALUES (?,?,?,?,?,?,?,?, 'Pending Review')").bind(id,reference,user.id,body.category_id,body.title.trim(),body.description.trim(),body.location.trim(),body.priority || "Normal").run();
    await logUpdate(env,id,user.id,"Pending Review","Complaint submitted by citizen.");
    return json({ok:true,id,reference},201);
  }
  if (path === "/api/admin/statistics" && user.role === "admin") {
    const stats=await env.DB.prepare("SELECT COUNT(*) total, SUM(status='Pending Review') pending, SUM(status='Assigned') assigned, SUM(status='In Progress') inProgress, SUM(status='Resolved') resolved, SUM(status='Rejected') rejected FROM complaints").first();
    const departments=await env.DB.prepare("SELECT d.name,COUNT(c.id) AS count FROM departments d LEFT JOIN complaints c ON c.department_id=d.id GROUP BY d.id ORDER BY count DESC").all();
    return json({stats,departments:departments.results});
  }
  const assignMatch=path.match(/^\/api\/admin\/complaints\/([^/]+)\/assign$/);
  if (assignMatch && method==="POST" && user.role==="admin") {
    const body=await request.json() as {department_id?:string;officer_id?:string};
    if(!body.department_id) return fail("Choose a department.");
    const department=await env.DB.prepare("SELECT name FROM departments WHERE id=?").bind(body.department_id).first<{name:string}>();
    if(!department) return fail("Department not found.",404);
    await env.DB.prepare("UPDATE complaints SET department_id=?,assigned_officer_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(body.department_id,body.officer_id || null,assignMatch[1]).run();
    await logUpdate(env,assignMatch[1],user.id,"Assigned",`Assigned to ${department.name}.`);
    return json({ok:true});
  }
  const statusMatch=path.match(/^\/api\/complaints\/([^/]+)\/status$/);
  if(statusMatch && method==="PATCH" && (user.role==="officer" || user.role==="admin")) {
    const body=await request.json() as {status?:string;note?:string};
    const allowed=["In Progress","Resolved","Rejected","Reopened","Closed"];
    if(!body.status || !allowed.includes(body.status)) return fail("Invalid status.");
    const complaint=await env.DB.prepare("SELECT * FROM complaints WHERE id=?").bind(statusMatch[1]).first<{department_id:string;status:string}>();
    if(!complaint) return fail("Complaint not found.",404);
    if(user.role==="officer" && complaint.department_id!==user.department_id) return fail("This complaint is not assigned to your department.",403);
    await logUpdate(env,statusMatch[1],user.id,body.status,body.note?.trim() || `Status changed to ${body.status}.`);
    if(body.status==="Resolved") await env.DB.prepare("UPDATE complaints SET resolution_note=? WHERE id=?").bind(body.note || "Marked as resolved by department officer.",statusMatch[1]).run();
    return json({ok:true});
  }
  const detailMatch=path.match(/^\/api\/complaints\/([^/]+)$/);
  if(detailMatch && method==="GET") {
    const complaint=await env.DB.prepare("SELECT c.*,u.name AS citizen_name,cat.name AS category_name,d.name AS department_name FROM complaints c JOIN users u ON u.id=c.citizen_id JOIN categories cat ON cat.id=c.category_id LEFT JOIN departments d ON d.id=c.department_id WHERE c.id=?").bind(detailMatch[1]).first<any>();
    if(!complaint) return fail("Complaint not found.",404);
    if(user.role==="citizen" && complaint.citizen_id!==user.id) return fail("Not allowed.",403);
    if(user.role==="officer" && complaint.department_id!==user.department_id) return fail("Not allowed.",403);
    const updates=await env.DB.prepare("SELECT cu.*,u.name AS actor_name FROM complaint_updates cu JOIN users u ON u.id=cu.actor_id WHERE cu.complaint_id=? ORDER BY cu.created_at DESC").bind(detailMatch[1]).all();
    return json({complaint,updates:updates.results});
  }
  const feedbackMatch=path.match(/^\/api\/complaints\/([^/]+)\/feedback$/);
  if(feedbackMatch && method==="POST" && user.role==="citizen") {
    const body=await request.json() as {rating?:number;comment?:string};
    const complaint=await env.DB.prepare("SELECT id,status,citizen_id FROM complaints WHERE id=?").bind(feedbackMatch[1]).first<{id:string;status:string;citizen_id:string}>();
    if(!complaint || complaint.citizen_id!==user.id || !["Resolved","Closed"].includes(complaint.status)) return fail("Feedback is available only for your resolved complaints.",400);
    if(!body.rating || body.rating<1 || body.rating>5) return fail("Choose a rating from 1 to 5.");
    await env.DB.prepare("INSERT INTO feedback (id,complaint_id,citizen_id,rating,comment) VALUES (?,?,?,?,?)").bind(uid(),complaint.id,user.id,body.rating,body.comment || "").run();
    await env.DB.prepare("UPDATE complaints SET status='Closed',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(complaint.id).run();
    await logUpdate(env,complaint.id,user.id,"Closed","Citizen submitted feedback and closed the complaint.");
    return json({ok:true},201);
  }
  return fail("API route not found.",404);
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url=new URL(request.url);
    if(url.pathname.startsWith("/api/")) {
      try { return await api(request,env); }
      catch(error) { console.error("CivicTrack API error",error); return fail("Something went wrong while processing your request.",500); }
    }
    return env.ASSETS.fetch(request);
  }
};