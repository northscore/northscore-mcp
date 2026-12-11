export type paths = Record<string, never>;
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * Game
         * @description A game with its league and sport always set, in canonical form.
         * @example {
         *       "away_team": {
         *         "score": 17,
         *         "team": {
         *           "abbreviation": "HAM",
         *           "id": "HAM",
         *           "name": {
         *             "en": "Hamilton Tiger-Cats"
         *           },
         *           "team_entity_id": "cfl_hamilton_tiger_cats"
         *         }
         *       },
         *       "broadcast": [
         *         "CBC"
         *       ],
         *       "competition": "REGULAR",
         *       "date": "2025-04-25T19:30:00Z",
         *       "home_team": {
         *         "score": 24,
         *         "team": {
         *           "abbreviation": "TOR",
         *           "id": "TOR",
         *           "name": {
         *             "en": "Toronto Argonauts"
         *           },
         *           "team_entity_id": "cfl_toronto_argonauts"
         *         }
         *       },
         *       "id": "CFL-2025-04-25-TOR-HAM",
         *       "league_entity_id": "cfl",
         *       "league_id": "cfl",
         *       "status": "FINAL",
         *       "venue": "BMO Field"
         *     }
         */
        Game: {
            /**
             * League Entity Id
             * @description Canonical league entity id, e.g. `chl_ohl`
             */
            league_entity_id: string;
            /**
             * Id
             * @description Source game id, or a stable id built when the source has none
             */
            id: string;
            /**
             * Livestats Id
             * @description Live stats game ID for gamecast routes
             */
            livestats_id?: string | null;
            /**
             * Slug
             * @description Human-readable URL slug, e.g. 2026-07-04-brampton-at-calgary
             */
            slug?: string | null;
            /**
             * Date
             * @description ISO 8601 date/time of the game
             */
            date?: string | null;
            /**
             * Time Tbd
             * @description True when only the game's date is known; `date` is then local midnight
             */
            time_tbd?: boolean | null;
            /** @description Current status of the game */
            status: components["schemas"]["GameStatus"];
            /**
             * Status Text
             * @description Source's live status text, e.g. '4th - 00:06' or 'Halftime'; None unless live
             */
            status_text?: string | null;
            /**
             * Period
             * @description Current period, quarter or half, e.g. '4th' or 'OT'
             */
            period?: string | number | null;
            /**
             * Clock
             * @description Live game clock, e.g. '04:12'
             */
            clock?: string | null;
            /** @description Home team details and score */
            home_team: components["schemas"]["TeamScore"];
            /** @description Away team details and score */
            away_team: components["schemas"]["TeamScore"];
            /**
             * League Id
             * @description Identifier for the league
             */
            league_id: string;
            /** @description Competition type */
            competition?: components["schemas"]["GameCompetition"] | null;
            /** Venue */
            venue?: string | null;
            /** Broadcast */
            broadcast?: string[];
            sport: components["schemas"]["GameSport"];
        };
        /**
         * GameCompetition
         * @description Type of competition for a game.
         * @enum {string}
         */
        GameCompetition: "REGULAR" | "PLAYOFFS" | "CHAMPIONSHIP" | "ALL_STAR" | "PRE_SEASON";
        /**
         * GameSport
         * @enum {string}
         */
        GameSport: "basketball" | "football" | "soccer" | "ice_hockey" | "volleyball" | "rugby" | "field_hockey";
        /**
         * GameStatus
         * @description Possible statuses for a game.
         * @enum {string}
         */
        GameStatus: "SCHEDULED" | "LIVE" | "FINAL" | "FINAL - OT" | "FINAL - SO" | "FINAL - 2OT" | "FINAL - 3OT" | "POSTPONED" | "CANCELLED" | "UNKNOWN";
        /**
         * GenericStandings
         * @description Basic win/loss standing for a team.
         * @example {
         *       "division": "West",
         *       "league_id": "cebl",
         *       "losses": 6,
         *       "rank": 2,
         *       "stats": {
         *         "goal_difference": 18,
         *         "points": 42
         *       },
         *       "team": {
         *         "abbreviation": "VAN",
         *         "id": "VAN01",
         *         "name": {
         *           "en": "Vancouver Bandits"
         *         },
         *         "short_name": {
         *           "en": "Vancouver"
         *         },
         *         "team_entity_id": "cebl_vancouver"
         *       },
         *       "wins": 12
         *     }
         */
        GenericStandings: {
            /** League Entity Id */
            league_entity_id?: string | null;
            /** @description Team identity */
            team: components["schemas"]["TeamInfo"];
            /**
             * Wins
             * @description Number of wins
             */
            wins: number;
            /**
             * Losses
             * @description Number of losses
             */
            losses: number;
            /**
             * Rank
             * @description Current rank in the standings
             */
            rank: number;
            /**
             * League Id
             * @description Identifier for the league
             */
            league_id: string;
            /**
             * Division
             * @description Division or group name
             */
            division?: string | null;
            /**
             * Stats
             * @description Additional stats relevant to standings
             */
            stats?: {
                [key: string]: number | string | null;
            };
        };
        /**
         * LocalizedText
         * @description Text with English and French translations.
         */
        LocalizedText: {
            /**
             * En
             * @description English text
             */
            en: string;
            /**
             * Fr
             * @description French text
             */
            fr?: string | null;
        };
        /**
         * TeamInfo
         * @description Unified team identity — replaces all scattered team fields.
         */
        TeamInfo: {
            /**
             * Id
             * @description Team identifier
             */
            id: string;
            /** @description Team name (bilingual) */
            name: components["schemas"]["LocalizedText"];
            /** @description Short team name (bilingual) */
            short_name?: components["schemas"]["LocalizedText"] | null;
            /**
             * Abbreviation
             * @description Team abbreviation (e.g., 'TOR', 'VAN')
             */
            abbreviation?: string | null;
            /**
             * Team Entity Id
             * @description Cross-platform team entity identifier
             */
            team_entity_id?: string | null;
        };
        /**
         * TeamScore
         * @description Team identity and score in a game.
         * @example {
         *       "score": 24,
         *       "team": {
         *         "abbreviation": "TOR",
         *         "id": "TOR",
         *         "name": {
         *           "en": "Toronto Argonauts"
         *         },
         *         "short_name": {
         *           "en": "Argonauts"
         *         },
         *         "team_entity_id": "cfl_toronto_argonauts"
         *       }
         *     }
         */
        TeamScore: {
            /** @description Team identity */
            team: components["schemas"]["TeamInfo"];
            /** Score */
            score?: number | null;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
