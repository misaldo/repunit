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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      challenge_entries: {
        Row: {
          challenge_id: string
          entered_at: string
          lift_id: string | null
          user_id: string
        }
        Insert: {
          challenge_id: string
          entered_at?: string
          lift_id?: string | null
          user_id: string
        }
        Update: {
          challenge_id?: string
          entered_at?: string
          lift_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_entries_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_entries_lift_id_fkey"
            columns: ["lift_id"]
            isOneToOne: false
            referencedRelation: "lifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          created_at: string
          created_by: string
          description: string
          ends_at: string
          id: string
          prize_amount: number | null
          prize_currency: string
          rules_url: string | null
          starts_at: string
          status: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description: string
          ends_at: string
          id?: string
          prize_amount?: number | null
          prize_currency?: string
          rules_url?: string | null
          starts_at: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          ends_at?: string
          id?: string
          prize_amount?: number | null
          prize_currency?: string
          rules_url?: string | null
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          content: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_achievements: {
        Row: {
          achievement_key: string
          awarded_at: string
          crew_id: string
          id: string
        }
        Insert: {
          achievement_key: string
          awarded_at?: string
          crew_id: string
          id?: string
        }
        Update: {
          achievement_key?: string
          awarded_at?: string
          crew_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_achievements_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_battles: {
        Row: {
          category: string
          challenger_crew_id: string
          created_at: string
          created_by: string
          ends_at: string
          id: string
          is_weekly: boolean
          opponent_crew_id: string
          starts_at: string
          status: string
          week_start: string | null
          winner_crew_id: string | null
        }
        Insert: {
          category: string
          challenger_crew_id: string
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          is_weekly?: boolean
          opponent_crew_id: string
          starts_at: string
          status?: string
          week_start?: string | null
          winner_crew_id?: string | null
        }
        Update: {
          category?: string
          challenger_crew_id?: string
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          is_weekly?: boolean
          opponent_crew_id?: string
          starts_at?: string
          status?: string
          week_start?: string | null
          winner_crew_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crew_battles_challenger_crew_id_fkey"
            columns: ["challenger_crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_battles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_battles_opponent_crew_id_fkey"
            columns: ["opponent_crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_battles_winner_crew_id_fkey"
            columns: ["winner_crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_members: {
        Row: {
          crew_id: string
          joined_at: string
          role: string
          user_id: string
        }
        Insert: {
          crew_id: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          crew_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_members_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      crews: {
        Row: {
          accent_color: string
          created_at: string
          description: string | null
          emblem: string
          id: string
          invite_code: string
          is_public: boolean
          logo_url: string | null
          max_members: number
          name: string
          owner_id: string
          total_xp: number
          updated_at: string
        }
        Insert: {
          accent_color?: string
          created_at?: string
          description?: string | null
          emblem?: string
          id?: string
          invite_code?: string
          is_public?: boolean
          logo_url?: string | null
          max_members?: number
          name: string
          owner_id: string
          total_xp?: number
          updated_at?: string
        }
        Update: {
          accent_color?: string
          created_at?: string
          description?: string | null
          emblem?: string
          id?: string
          invite_code?: string
          is_public?: boolean
          logo_url?: string | null
          max_members?: number
          name?: string
          owner_id?: string
          total_xp?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crews_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_requests: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friend_requests_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lift_video_fingerprints: {
        Row: {
          created_at: string
          frame_hashes: string[]
          lift_id: string
          sha256: string
        }
        Insert: {
          created_at?: string
          frame_hashes?: string[]
          lift_id: string
          sha256: string
        }
        Update: {
          created_at?: string
          frame_hashes?: string[]
          lift_id?: string
          sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "lift_video_fingerprints_lift_id_fkey"
            columns: ["lift_id"]
            isOneToOne: true
            referencedRelation: "lifts"
            referencedColumns: ["id"]
          },
        ]
      }
      lifter_challenges: {
        Row: {
          accepted_at: string | null
          challenged_id: string
          challenger_id: string
          completed_at: string | null
          created_at: string
          due_at: string
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          source_lift_id: string | null
          status: string
          target_weight_kg: number
          winner_id: string | null
        }
        Insert: {
          accepted_at?: string | null
          challenged_id: string
          challenger_id: string
          completed_at?: string | null
          created_at?: string
          due_at?: string
          exercise: Database["public"]["Enums"]["exercise"]
          id?: string
          source_lift_id?: string | null
          status?: string
          target_weight_kg: number
          winner_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          challenged_id?: string
          challenger_id?: string
          completed_at?: string | null
          created_at?: string
          due_at?: string
          exercise?: Database["public"]["Enums"]["exercise"]
          id?: string
          source_lift_id?: string | null
          status?: string
          target_weight_kg?: number
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lifter_challenges_challenged_id_fkey"
            columns: ["challenged_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifter_challenges_challenger_id_fkey"
            columns: ["challenger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifter_challenges_source_lift_id_fkey"
            columns: ["source_lift_id"]
            isOneToOne: false
            referencedRelation: "lifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifter_challenges_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lifts: {
        Row: {
          ai_analysis: Json | null
          ai_reps_confidence: number | null
          ai_reps_detected: number | null
          ai_reps_match: boolean | null
          ai_weight_confidence: number | null
          ai_weight_match: boolean | null
          ai_weight_read_kg: number | null
          created_at: string
          description: string | null
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          lifted_on: string
          plate_video_path: string | null
          reps: number
          status: Database["public"]["Enums"]["lift_status"]
          updated_at: string
          user_id: string
          verification_reason: string | null
          verified_at: string | null
          video_path: string | null
          weight_kg: number
          xp_awarded_at: string | null
        }
        Insert: {
          ai_analysis?: Json | null
          ai_reps_confidence?: number | null
          ai_reps_detected?: number | null
          ai_reps_match?: boolean | null
          ai_weight_confidence?: number | null
          ai_weight_match?: boolean | null
          ai_weight_read_kg?: number | null
          created_at?: string
          description?: string | null
          exercise: Database["public"]["Enums"]["exercise"]
          id?: string
          lifted_on?: string
          plate_video_path?: string | null
          reps: number
          status?: Database["public"]["Enums"]["lift_status"]
          updated_at?: string
          user_id: string
          verification_reason?: string | null
          verified_at?: string | null
          video_path?: string | null
          weight_kg: number
          xp_awarded_at?: string | null
        }
        Update: {
          ai_analysis?: Json | null
          ai_reps_confidence?: number | null
          ai_reps_detected?: number | null
          ai_reps_match?: boolean | null
          ai_weight_confidence?: number | null
          ai_weight_match?: boolean | null
          ai_weight_read_kg?: number | null
          created_at?: string
          description?: string | null
          exercise?: Database["public"]["Enums"]["exercise"]
          id?: string
          lifted_on?: string
          plate_video_path?: string | null
          reps?: number
          status?: Database["public"]["Enums"]["lift_status"]
          updated_at?: string
          user_id?: string
          verification_reason?: string | null
          verified_at?: string | null
          video_path?: string | null
          weight_kg?: number
          xp_awarded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          battle: boolean
          challenge: boolean
          comment: boolean
          lift: boolean
          like: boolean
          pr: boolean
          push_enabled: boolean
          rank: boolean
          streak: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          battle?: boolean
          challenge?: boolean
          comment?: boolean
          lift?: boolean
          like?: boolean
          pr?: boolean
          push_enabled?: boolean
          rank?: boolean
          streak?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          battle?: boolean
          challenge?: boolean
          comment?: boolean
          lift?: boolean
          like?: boolean
          pr?: boolean
          push_enabled?: boolean
          rank?: boolean
          streak?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string
          created_at: string
          href: string | null
          id: string
          kind: string
          new_rank: number | null
          previous_rank: number | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          body: string
          created_at?: string
          href?: string | null
          id?: string
          kind: string
          new_rank?: number | null
          previous_rank?: number | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          created_at?: string
          href?: string | null
          id?: string
          kind?: string
          new_rank?: number | null
          previous_rank?: number | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          content: string | null
          created_at: string
          id: string
          lift_id: string | null
          media_path: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          lift_id?: string | null
          media_path?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          lift_id?: string | null
          media_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_lift_id_fkey"
            columns: ["lift_id"]
            isOneToOne: false
            referencedRelation: "lifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          country_code: string | null
          created_at: string
          display_name: string | null
          equipped_frame: string | null
          equipped_name_color: string | null
          equipped_title: string | null
          id: string
          top_opt_out: boolean
          updated_at: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          country_code?: string | null
          created_at?: string
          display_name?: string | null
          equipped_frame?: string | null
          equipped_name_color?: string | null
          equipped_title?: string | null
          id: string
          top_opt_out?: boolean
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          country_code?: string | null
          created_at?: string
          display_name?: string | null
          equipped_frame?: string | null
          equipped_name_color?: string | null
          equipped_title?: string | null
          id?: string
          top_opt_out?: boolean
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repunit_cosmetics: {
        Row: {
          achievement_key: string
          cosmetic_key: string
          cosmetic_type: string
          created_at: string
          label: string
          value: string
        }
        Insert: {
          achievement_key: string
          cosmetic_key: string
          cosmetic_type: string
          created_at?: string
          label: string
          value: string
        }
        Update: {
          achievement_key?: string
          cosmetic_key?: string
          cosmetic_type?: string
          created_at?: string
          label?: string
          value?: string
        }
        Relationships: []
      }
      repunit_event_entries: {
        Row: {
          best_kg: number
          event_id: string
          first_participated_at: string
          lift_count: number
          user_id: string
          volume_kg: number
        }
        Insert: {
          best_kg?: number
          event_id: string
          first_participated_at?: string
          lift_count?: number
          user_id: string
          volume_kg?: number
        }
        Update: {
          best_kg?: number
          event_id?: string
          first_participated_at?: string
          lift_count?: number
          user_id?: string
          volume_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "repunit_event_entries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "repunit_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repunit_event_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repunit_events: {
        Row: {
          created_at: string
          created_by: string
          description: string
          ends_at: string
          exercise: Database["public"]["Enums"]["exercise"] | null
          id: string
          starts_at: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          ends_at: string
          exercise?: Database["public"]["Enums"]["exercise"] | null
          id?: string
          starts_at: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          ends_at?: string
          exercise?: Database["public"]["Enums"]["exercise"] | null
          id?: string
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "repunit_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repunit_rivalry_challenges: {
        Row: {
          challenger_id: string
          created_at: string
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          rival_id: string
          status: string
        }
        Insert: {
          challenger_id: string
          created_at?: string
          exercise: Database["public"]["Enums"]["exercise"]
          id?: string
          rival_id: string
          status?: string
        }
        Update: {
          challenger_id?: string
          created_at?: string
          exercise?: Database["public"]["Enums"]["exercise"]
          id?: string
          rival_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "repunit_rivalry_challenges_challenger_id_fkey"
            columns: ["challenger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repunit_rivalry_challenges_rival_id_fkey"
            columns: ["rival_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repunit_user_cosmetics: {
        Row: {
          cosmetic_key: string
          unlocked_at: string
          user_id: string
        }
        Insert: {
          cosmetic_key: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          cosmetic_key?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "repunit_user_cosmetics_cosmetic_key_fkey"
            columns: ["cosmetic_key"]
            isOneToOne: false
            referencedRelation: "repunit_cosmetics"
            referencedColumns: ["cosmetic_key"]
          },
          {
            foreignKeyName: "repunit_user_cosmetics_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      top_rank_snapshots: {
        Row: {
          created_at: string
          id: number
          lift: string
          rank_position: number
          snapshot_week: string
          user_id: string
          value_kg: number
        }
        Insert: {
          created_at?: string
          id?: never
          lift: string
          rank_position: number
          snapshot_week: string
          user_id: string
          value_kg: number
        }
        Update: {
          created_at?: string
          id?: never
          lift?: string
          rank_position?: number
          snapshot_week?: string
          user_id?: string
          value_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "top_rank_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_achievements: {
        Row: {
          achievement_key: string
          earned_at: string
          id: string
          user_id: string
        }
        Insert: {
          achievement_key: string
          earned_at?: string
          id?: string
          user_id: string
        }
        Update: {
          achievement_key?: string
          earned_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_pr_events: {
        Row: {
          created_at: string
          exercise: string
          lift_id: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          created_at: string
          exercise: string
          lift_id: string
          user_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          exercise?: string
          lift_id?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_pr_events_lift_id_fkey"
            columns: ["lift_id"]
            isOneToOne: true
            referencedRelation: "lifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_pr_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_pr_goals: {
        Row: {
          baseline_pr_count: number
          created_at: string
          target_pr_count: number
          user_id: string
        }
        Insert: {
          baseline_pr_count?: number
          created_at?: string
          target_pr_count?: number
          user_id: string
        }
        Update: {
          baseline_pr_count?: number
          created_at?: string
          target_pr_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_pr_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_progress: {
        Row: {
          current_streak: number
          last_activity_on: string | null
          longest_streak: number
          updated_at: string
          user_id: string
          xp: number
        }
        Insert: {
          current_streak?: number
          last_activity_on?: string | null
          longest_streak?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          current_streak?: number
          last_activity_on?: string | null
          longest_streak?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      workout_plan_exercises: {
        Row: {
          created_at: string
          exercise_name: string
          id: string
          notes: string | null
          plan_id: string
          position: number
          reps: string
          rest_seconds: number
          sets: number
        }
        Insert: {
          created_at?: string
          exercise_name: string
          id?: string
          notes?: string | null
          plan_id: string
          position?: number
          reps: string
          rest_seconds?: number
          sets: number
        }
        Update: {
          created_at?: string
          exercise_name?: string
          id?: string
          notes?: string | null
          plan_id?: string
          position?: number
          reps?: string
          rest_seconds?: number
          sets?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_plan_exercises_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_plans: {
        Row: {
          created_at: string
          description: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
          visibility: string
          workout_day: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          title: string
          updated_at?: string
          user_id: string
          visibility?: string
          workout_day?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
          visibility?: string
          workout_day?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_create_repunit_event: {
        Args: {
          _description: string
          _ends_at: string
          _exercise?: Database["public"]["Enums"]["exercise"]
          _starts_at: string
          _title: string
        }
        Returns: string
      }
      admin_list_pending_lifts: {
        Args: never
        Returns: {
          ai_analysis: Json | null
          ai_reps_confidence: number | null
          ai_reps_detected: number | null
          ai_reps_match: boolean | null
          ai_weight_confidence: number | null
          ai_weight_match: boolean | null
          ai_weight_read_kg: number | null
          created_at: string
          description: string | null
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          lifted_on: string
          plate_video_path: string | null
          reps: number
          status: Database["public"]["Enums"]["lift_status"]
          updated_at: string
          user_id: string
          verification_reason: string | null
          verified_at: string | null
          video_path: string | null
          weight_kg: number
          xp_awarded_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "lifts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_review_lift: {
        Args: { _decision: string; _lift_id: string }
        Returns: {
          ai_analysis: Json | null
          ai_reps_confidence: number | null
          ai_reps_detected: number | null
          ai_reps_match: boolean | null
          ai_weight_confidence: number | null
          ai_weight_match: boolean | null
          ai_weight_read_kg: number | null
          created_at: string
          description: string | null
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          lifted_on: string
          plate_video_path: string | null
          reps: number
          status: Database["public"]["Enums"]["lift_status"]
          updated_at: string
          user_id: string
          verification_reason: string | null
          verified_at: string | null
          video_path: string | null
          weight_kg: number
          xp_awarded_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "lifts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      are_friends: { Args: { _left: string; _right: string }; Returns: boolean }
      accept_friend_qr_invite: { Args: { _token: string }; Returns: undefined }
      create_friend_qr_invite: { Args: never; Returns: string }
      match_repunit_contacts: {
        Args: { _phones: string[] }
        Returns: {
          avatar_url: string | null
          display_name: string | null
          id: string
          username: string
        }[]
      }
      attach_lift_video: {
        Args: { _lift_id: string; _video_path: string }
        Returns: {
          ai_analysis: Json | null
          ai_reps_confidence: number | null
          ai_reps_detected: number | null
          ai_reps_match: boolean | null
          ai_weight_confidence: number | null
          ai_weight_match: boolean | null
          ai_weight_read_kg: number | null
          created_at: string
          description: string | null
          exercise: Database["public"]["Enums"]["exercise"]
          id: string
          lifted_on: string
          plate_video_path: string | null
          reps: number
          status: Database["public"]["Enums"]["lift_status"]
          updated_at: string
          user_id: string
          verification_reason: string | null
          verified_at: string | null
          video_path: string | null
          weight_kg: number
          xp_awarded_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "lifts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      capture_top_rank_snapshot: { Args: never; Returns: number }
      challenge_crew: {
        Args: { _category: string; _challenger: string; _opponent: string }
        Returns: string
      }
      complete_crew_battle: { Args: { _battle: string }; Returns: undefined }
      crew_invite_code: { Args: { _crew: string }; Returns: string }
      crew_leaderboard: {
        Args: { _exercise: string; _from?: string; _to?: string }
        Returns: {
          accent_color: string
          emblem: string
          id: string
          is_mine: boolean
          members: number
          name: string
          total: number
          wins: number
        }[]
      }
      crew_preview: {
        Args: { _code: string }
        Returns: {
          description: string
          id: string
          member_count: number
          name: string
        }[]
      }
      ensure_weekly_crew_battles: {
        Args: { _crew: string }
        Returns: undefined
      }
      expire_lifter_challenges: { Args: never; Returns: number }
      friendship_status: { Args: { _other: string }; Returns: Json }
      get_my_rank: {
        Args: { _lift: string; _period?: string; _scope?: string }
        Returns: Json
      }
      get_rank_movers: {
        Args: { _lift?: string; _limit?: number }
        Returns: {
          avatar_url: string
          current_rank: number
          display_name: string
          is_new: boolean
          places_gained: number
          previous_rank: number
          user_id: string
          username: string
        }[]
      }
      get_top_crews: {
        Args: { _lift: string; _limit?: number; _period?: string }
        Returns: {
          accent_color: string
          crew_id: string
          emblem: string
          member_count: number
          name: string
          rank_position: number
          score: number
        }[]
      }
      get_top_lifters: {
        Args: {
          _cursor?: Json
          _lift: string
          _limit?: number
          _period?: string
          _scope?: string
        }
        Returns: {
          avatar_url: string
          display_name: string
          has_video: boolean
          lift_id: string
          lifted_on: string
          rank_position: number
          reps: number
          user_id: string
          username: string
          weight_kg: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_crew_member: {
        Args: { _crew: string; _user: string }
        Returns: boolean
      }
      join_crew: { Args: { _code: string }; Returns: string }
      join_public_crew: { Args: { _crew: string }; Returns: string }
      leaderboard: {
        Args: {
          _crew?: string
          _exercise: Database["public"]["Enums"]["exercise"]
          _since?: string
        }
        Returns: {
          avatar_url: string
          display_name: string
          lift_id: string
          lifted_on: string
          reps: number
          status: Database["public"]["Enums"]["lift_status"]
          user_id: string
          username: string
          weight_kg: number
        }[]
      }
      remove_crew_member: {
        Args: { _crew: string; _member: string }
        Returns: undefined
      }
      remove_friend: { Args: { _other: string }; Returns: undefined }
      repunit_challenge_back: {
        Args: {
          _exercise: Database["public"]["Enums"]["exercise"]
          _rival_id: string
        }
        Returns: string
      }
      repunit_check_my_streak_loss: { Args: never; Returns: undefined }
      repunit_equip_cosmetic: {
        Args: { _cosmetic_key: string }
        Returns: undefined
      }
      repunit_event_leaderboard: {
        Args: { _event_id: string }
        Returns: {
          avatar_url: string
          best_kg: number
          display_name: string
          lift_count: number
          rank_position: number
          user_id: string
          username: string
          volume_kg: number
        }[]
      }
      respond_crew_battle: {
        Args: { _accept: boolean; _battle: string }
        Returns: undefined
      }
      respond_friend_request: {
        Args: { _accept: boolean; _request: string }
        Returns: undefined
      }
      rotate_crew_invite: { Args: { _crew: string }; Returns: string }
      send_friend_request: { Args: { _recipient: string }; Returns: string }
      set_crew_visibility: {
        Args: { _crew: string; _public: boolean }
        Returns: undefined
      }
      set_top_opt_out: { Args: { _opt_out: boolean }; Returns: undefined }
      update_crew_capacity: {
        Args: { _crew: string; _max_members: number }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      exercise: "bench" | "squat" | "deadlift" | "ohp" | "pullup"
      lift_status:
        | "PENDING"
        | "AI_ANALYZING"
        | "AI_CHECKED"
        | "NEEDS_REVIEW"
        | "VERIFIED"
        | "REJECTED"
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
    Enums: {
      app_role: ["admin", "moderator", "user"],
      exercise: ["bench", "squat", "deadlift", "ohp", "pullup"],
      lift_status: [
        "PENDING",
        "AI_ANALYZING",
        "AI_CHECKED",
        "NEEDS_REVIEW",
        "VERIFIED",
        "REJECTED",
      ],
    },
  },
} as const
