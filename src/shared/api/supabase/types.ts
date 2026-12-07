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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          actual_cost: number | null
          car_protection: string | null
          client_id: number | null
          created_at: string | null
          end_time: string | null
          estimated_cost: number | null
          id: number
          payment_method: string | null
          price: number | null
          readiness_status: string | null
          scheduled_date: string | null
          service_id: number | null
          service_photos: string[] | null
          service_type: string | null
          special_instructions: string | null
          staff_id: number | null
          start_time: string | null
          status: string | null
          user_id: string | null
          vehicle_id: number | null
        }
        ComputedFields: never
        Insert: {
          actual_cost?: number | null
          car_protection?: string | null
          client_id?: number | null
          created_at?: string | null
          end_time?: string | null
          estimated_cost?: number | null
          id?: number
          payment_method?: string | null
          price?: number | null
          readiness_status?: string | null
          scheduled_date?: string | null
          service_id?: number | null
          service_photos?: string[] | null
          service_type?: string | null
          special_instructions?: string | null
          staff_id?: number | null
          start_time?: string | null
          status?: string | null
          user_id?: string | null
          vehicle_id?: number | null
        }
        Update: {
          actual_cost?: number | null
          car_protection?: string | null
          client_id?: number | null
          created_at?: string | null
          end_time?: string | null
          estimated_cost?: number | null
          id?: number
          payment_method?: string | null
          price?: number | null
          readiness_status?: string | null
          scheduled_date?: string | null
          service_id?: number | null
          service_photos?: string[] | null
          service_type?: string | null
          special_instructions?: string | null
          staff_id?: number | null
          start_time?: string | null
          status?: string | null
          user_id?: string | null
          vehicle_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "client_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_cards: {
        Row: {
          card_type: string | null
          client_id: number | null
          created_at: string | null
          discount_percentage: number | null
          id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          card_type?: string | null
          client_id?: number | null
          created_at?: string | null
          discount_percentage?: number | null
          id?: number
          user_id?: string | null
        }
        Update: {
          card_type?: string | null
          client_id?: number | null
          created_at?: string | null
          discount_percentage?: number | null
          id?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_cards_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "client_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_cards_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_certificates: {
        Row: {
          amount: number | null
          appointments: number | null
          certificate_number: string | null
          client_id: number | null
          created_at: string | null
          id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          appointments?: number | null
          certificate_number?: string | null
          client_id?: number | null
          created_at?: string | null
          id?: number
          user_id?: string | null
        }
        Update: {
          amount?: number | null
          appointments?: number | null
          certificate_number?: string | null
          client_id?: number | null
          created_at?: string | null
          id?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_certificates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "client_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_certificates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_visits_archive: {
        Row: {
          client_id: number | null
          cost: number | null
          created_at: string | null
          id: number
          service_type: string | null
          user_id: string | null
          visit_date: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: number | null
          cost?: number | null
          created_at?: string | null
          id?: number
          service_type?: string | null
          user_id?: string | null
          visit_date?: string | null
        }
        Update: {
          client_id?: number | null
          cost?: number | null
          created_at?: string | null
          id?: number
          service_type?: string | null
          user_id?: string | null
          visit_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_visits_archive_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "client_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_visits_archive_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          car_delivery_time: string | null
          created_at: string | null
          customer_id: string | null
          email: string | null
          favorite_coffee: string | null
          favorite_water: string | null
          id: number
          messenger_app: string | null
          messenger_username: string | null
          name: string
          occupation: string | null
          payment_preferences: string | null
          phone: string | null
          preferred_music: string | null
          preferred_temperature: string | null
          preferred_time: string | null
          special_notes: string | null
          tags: string[] | null
          user_id: string | null
          work_preferences: string | null
        }
        ComputedFields: never
        Insert: {
          car_delivery_time?: string | null
          created_at?: string | null
          customer_id?: string | null
          email?: string | null
          favorite_coffee?: string | null
          favorite_water?: string | null
          id?: number
          messenger_app?: string | null
          messenger_username?: string | null
          name: string
          occupation?: string | null
          payment_preferences?: string | null
          phone?: string | null
          preferred_music?: string | null
          preferred_temperature?: string | null
          preferred_time?: string | null
          special_notes?: string | null
          tags?: string[] | null
          user_id?: string | null
          work_preferences?: string | null
        }
        Update: {
          car_delivery_time?: string | null
          created_at?: string | null
          customer_id?: string | null
          email?: string | null
          favorite_coffee?: string | null
          favorite_water?: string | null
          id?: number
          messenger_app?: string | null
          messenger_username?: string | null
          name?: string
          occupation?: string | null
          payment_preferences?: string | null
          phone?: string | null
          preferred_music?: string | null
          preferred_temperature?: string | null
          preferred_time?: string | null
          special_notes?: string | null
          tags?: string[] | null
          user_id?: string | null
          work_preferences?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number | null
          appointment_id: number | null
          created_at: string | null
          id: number
          payment_date: string | null
          payment_method: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          appointment_id?: number | null
          created_at?: string | null
          id?: number
          payment_date?: string | null
          payment_method?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number | null
          appointment_id?: number | null
          created_at?: string | null
          id?: number
          payment_date?: string | null
          payment_method?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          secondary_email: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          secondary_email?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          secondary_email?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          category: string | null
          cost_breakdown: Json | null
          created_at: string | null
          description: string | null
          duration_min: number | null
          duration_minutes: number | null
          id: number
          materials: Json | null
          name: string
          price: number | null
          step_instructions: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cost_breakdown?: Json | null
          created_at?: string | null
          description?: string | null
          duration_min?: number | null
          duration_minutes?: number | null
          id?: number
          materials?: Json | null
          name: string
          price?: number | null
          step_instructions?: string | null
          user_id?: string | null
        }
        Update: {
          category?: string | null
          cost_breakdown?: Json | null
          created_at?: string | null
          description?: string | null
          duration_min?: number | null
          duration_minutes?: number | null
          id?: number
          materials?: Json | null
          name?: string
          price?: number | null
          step_instructions?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      shifts: {
        Row: {
          created_at: string | null
          end_time: string
          id: number
          shift_date: string
          staff_id: number | null
          start_time: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          end_time: string
          id?: number
          shift_date: string
          staff_id?: number | null
          start_time: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          end_time?: string
          id?: number
          shift_date?: string
          staff_id?: number | null
          start_time?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shifts_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          address: string | null
          admin_comments: string | null
          ambitions: string | null
          created_at: string | null
          daily_rate: number | null
          date_of_employment: string | null
          email: string | null
          hourly_rate: number | null
          id: number
          id_number: string | null
          job_position: string | null
          monthly_salary: number | null
          name: string
          payment_type: string | null
          personality_traits_negative: string[] | null
          personality_traits_positive: string[] | null
          phone: string | null
          position: string | null
          profile_photo: string | null
          role: string | null
          skills: string[] | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          admin_comments?: string | null
          ambitions?: string | null
          created_at?: string | null
          daily_rate?: number | null
          date_of_employment?: string | null
          email?: string | null
          hourly_rate?: number | null
          id?: number
          id_number?: string | null
          job_position?: string | null
          monthly_salary?: number | null
          name: string
          payment_type?: string | null
          personality_traits_negative?: string[] | null
          personality_traits_positive?: string[] | null
          phone?: string | null
          position?: string | null
          profile_photo?: string | null
          role?: string | null
          skills?: string[] | null
          user_id?: string | null
        }
        Update: {
          address?: string | null
          admin_comments?: string | null
          ambitions?: string | null
          created_at?: string | null
          daily_rate?: number | null
          date_of_employment?: string | null
          email?: string | null
          hourly_rate?: number | null
          id?: number
          id_number?: string | null
          job_position?: string | null
          monthly_salary?: number | null
          name?: string
          payment_type?: string | null
          personality_traits_negative?: string[] | null
          personality_traits_positive?: string[] | null
          phone?: string | null
          position?: string | null
          profile_photo?: string | null
          role?: string | null
          skills?: string[] | null
          user_id?: string | null
        }
        Relationships: []
      }
      staff_documents: {
        Row: {
          created_at: string
          document_type: string | null
          file_path: string | null
          file_size: number | null
          file_url: string
          id: number
          mime_type: string | null
          name: string
          staff_id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type?: string | null
          file_path?: string | null
          file_size?: number | null
          file_url: string
          id?: number
          mime_type?: string | null
          name: string
          staff_id: number
          user_id?: string | null
        }
        Update: {
          created_at?: string
          document_type?: string | null
          file_path?: string | null
          file_size?: number | null
          file_url?: string
          id?: number
          mime_type?: string | null
          name?: string
          staff_id?: number
          user_id?: string | null
        }
        Relationships: []
      }
      stocktakings: {
        Row: {
          created_at: string
          id: string
          items_needing_restock: number
          notes: string | null
          snapshot: NonNullable<Json>
          stocktaking_date: string
          total_items_checked: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items_needing_restock?: number
          notes?: string | null
          snapshot?: NonNullable<Json>
          stocktaking_date?: string
          total_items_checked?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          items_needing_restock?: number
          notes?: string | null
          snapshot?: NonNullable<Json>
          stocktaking_date?: string
          total_items_checked?: number
          user_id?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          brand: string
          color: string | null
          created_at: string | null
          id: number
          license_plate: string
          model: string
          owner_id: number | null
          photos: string[] | null
          user_id: string | null
          vin: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          brand: string
          color?: string | null
          created_at?: string | null
          id?: number
          license_plate: string
          model: string
          owner_id?: number | null
          photos?: string[] | null
          user_id?: string | null
          vin?: string | null
          year?: number | null
        }
        Update: {
          brand?: string
          color?: string | null
          created_at?: string | null
          id?: number
          license_plate?: string
          model?: string
          owner_id?: number | null
          photos?: string[] | null
          user_id?: string | null
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "client_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_items: {
        Row: {
          category: string | null
          cost_per_unit: number | null
          created_at: string | null
          id: number
          low_stock_at: number | null
          min_stock_level: number | null
          name: string
          photo: string | null
          quantity: number | null
          supplier: string | null
          unit: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cost_per_unit?: number | null
          created_at?: string | null
          id?: number
          low_stock_at?: number | null
          min_stock_level?: number | null
          name: string
          photo?: string | null
          quantity?: number | null
          supplier?: string | null
          unit?: string | null
          user_id?: string | null
        }
        Update: {
          category?: string | null
          cost_per_unit?: number | null
          created_at?: string | null
          id?: number
          low_stock_at?: number | null
          min_stock_level?: number | null
          name?: string
          photo?: string | null
          quantity?: number | null
          supplier?: string | null
          unit?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      client_stats: {
        Row: {
          email: string | null
          id: number | null
          name: string | null
          phone: string | null
          total_appointments: number | null
          total_spent: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      execute_sql: { Args: { query: string }; Returns: Json }
      current_org_id: { Args: Record<string, never>; Returns: string }
      create_organization: { Args: { _name: string; _niche?: string }; Returns: string }
      set_active_org: { Args: { _org: string }; Returns: undefined }
      accept_invite: { Args: { _token: string }; Returns: string }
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
