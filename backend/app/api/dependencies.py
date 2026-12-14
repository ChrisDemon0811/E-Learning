from fastapi import Request

from app.integrations.supabase import SupabaseConnection


def get_supabase(request: Request) -> SupabaseConnection:
    connection: SupabaseConnection = request.app.state.supabase
    return connection
