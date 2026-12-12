export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_actions: {
        Row: {
          action: string
          actor: string
          created_at: string
          details: string | null
          id: string
          invoice_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string
          created_at?: string
          details?: string | null
          id?: string
          invoice_id?: string | null
          user_id?: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          details?: string | null
          id?: string
          invoice_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_actions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_settings: {
        Row: {
          ai_daily_limit: number
          company_name: string
          digest_day: number
          digest_enabled: boolean
          digest_hour: number
          first_reminder_days: number
          handoff_amount: number
          max_reminders: number
          owner_name: string
          repeat_every_days: number
          require_approval: boolean
          sender_email: string
          style_notes: string
          timezone: string
          tone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_daily_limit?: number
          company_name?: string
          digest_day?: number
          digest_enabled?: boolean
          digest_hour?: number
          first_reminder_days?: number
          handoff_amount?: number
          max_reminders?: number
          owner_name?: string
          repeat_every_days?: number
          require_approval?: boolean
          sender_email?: string
          style_notes?: string
          timezone?: string
          tone?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          ai_daily_limit?: number
          company_name?: string
          digest_day?: number
          digest_enabled?: boolean
          digest_hour?: number
          first_reminder_days?: number
          handoff_amount?: number
          max_reminders?: number
          owner_name?: string
          repeat_every_days?: number
          require_approval?: boolean
          sender_email?: string
          style_notes?: string
          timezone?: string
          tone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_requests: {
        Row: {
          created_at: string
          id: string
          invoice_ids: string[]
          message_id: string | null
          updated_at: string
          use_template: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          invoice_ids?: string[]
          message_id?: string | null
          updated_at?: string
          use_template?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_ids?: string[]
          message_id?: string | null
          updated_at?: string
          use_template?: boolean
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          created_at: string
          function: string
          id: string
          input_fields: string[]
          invoice_id: string
          latency_ms: number
          model: string
          reason: string | null
          request_id: string
          source: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          function: string
          id?: string
          input_fields?: string[]
          invoice_id: string
          latency_ms?: number
          model: string
          reason?: string | null
          request_id: string
          source?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          function?: string
          id?: string
          input_fields?: string[]
          invoice_id?: string
          latency_ms?: number
          model?: string
          reason?: string | null
          request_id?: string
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      digest_runs: {
        Row: {
          id: string
          sent_at: string
          status: string
          user_id: string
          week: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          sent_at?: string
          status?: string
          user_id?: string
          week: string
        }
        Update: {
          id?: string
          sent_at?: string
          status?: string
          user_id?: string
          week?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount: number
          amount_received: number
          ap_email: string | null
          confirmed_unpaid_at: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          currency: string
          customer_name: string
          due_date: string
          id: string
          invoice_number: string
          issued_date: string | null
          last_reminded_at: string | null
          notes: string | null
          original_amount: number | null
          paid_at: string | null
          paid_by: string | null
          paid_by_label: string | null
          paid_previous_received: number | null
          pdf_url: string | null
          po_number: string | null
          promised_date: string | null
          reminders_sent: number
          status: string
          status_before_paid: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          amount_received?: number
          ap_email?: string | null
          confirmed_unpaid_at?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          customer_name: string
          due_date: string
          id?: string
          invoice_number: string
          issued_date?: string | null
          last_reminded_at?: string | null
          notes?: string | null
          original_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          paid_by_label?: string | null
          paid_previous_received?: number | null
          pdf_url?: string | null
          po_number?: string | null
          promised_date?: string | null
          reminders_sent?: number
          status?: string
          status_before_paid?: string | null
          user_id?: string
        }
        Update: {
          amount?: number
          amount_received?: number
          ap_email?: string | null
          confirmed_unpaid_at?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          customer_name?: string
          due_date?: string
          id?: string
          invoice_number?: string
          issued_date?: string | null
          last_reminded_at?: string | null
          notes?: string | null
          original_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          paid_by_label?: string | null
          paid_previous_received?: number | null
          pdf_url?: string | null
          po_number?: string | null
          promised_date?: string | null
          reminders_sent?: number
          status?: string
          status_before_paid?: string | null
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          ai_request_id: string | null
          body: string
          cancelled_from_status: string | null
          channel: string
          classification: string | null
          created_at: string
          direction: string
          id: string
          invoice_id: string
          regeneration_count: number
          risk_reason: string | null
          sent_at: string | null
          source: string | null
          status: string
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_request_id?: string | null
          body: string
          cancelled_from_status?: string | null
          channel?: string
          classification?: string | null
          created_at?: string
          direction: string
          id?: string
          invoice_id: string
          regeneration_count?: number
          risk_reason?: string | null
          sent_at?: string | null
          source?: string | null
          status?: string
          subject?: string | null
          user_id?: string
        }
        Update: {
          ai_request_id?: string | null
          body?: string
          cancelled_from_status?: string | null
          channel?: string
          classification?: string | null
          created_at?: string
          direction?: string
          id?: string
          invoice_id?: string
          regeneration_count?: number
          risk_reason?: string | null
          sent_at?: string | null
          source?: string | null
          status?: string
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirm_reply_date: {
        Args: { p_date: string; p_invoice_id: string }
        Returns: undefined
      }
      invoice_control: {
        Args: { p_action: string; p_invoice_id: string }
        Returns: undefined
      }
      invoice_payment: {
        Args: {
          p_confirmed?: boolean
          p_invoice_id: string
          p_mode: string
          p_received?: number
        }
        Returns: number
      }
      record_invoice_reply: {
        Args: {
          p_category: string
          p_check_date?: string
          p_invoice_id: string
          p_summary: string
          p_text: string
        }
        Returns: string
      }
      reserve_ai_attempt: {
        Args: {
          p_function: string
          p_input_fields: string[]
          p_invoice_id: string
          p_message_id?: string
          p_model: string
          p_request_id: string
          p_user_id: string
        }
        Returns: string
      }
      review_message: {
        Args: {
          p_action: string
          p_body: string
          p_confirmed?: boolean
          p_message_id: string
        }
        Returns: undefined
      }
      save_ai_draft: {
        Args: {
          p_amount: number
          p_body: string
          p_due_date: string
          p_invoice_id: string
          p_message_id?: string
          p_reason: string
          p_request_id: string
          p_source: string
          p_step: number
          p_subject: string
          p_template: string
          p_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
