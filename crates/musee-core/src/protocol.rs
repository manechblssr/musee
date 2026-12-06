use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommentEntry {
    pub id: String,
    pub work: String,
    pub name: String,
    pub text: String,
    pub model: i64,
    pub seed: u32,
    pub date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuestbookEntry {
    pub id: String,
    pub name: String,
    pub text: String,
    pub date: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PostCommentReq {
    #[serde(default)]
    pub work: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub model: Option<i64>,
    #[serde(default)]
    pub seed: Option<u64>,
    #[serde(default)]
    pub site: Option<String>,
    #[serde(default)]
    pub elapsed: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PostGuestbookReq {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub site: Option<String>,
    #[serde(default)]
    pub elapsed: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostCommentRes {
    pub entry: CommentEntry,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostGuestbookRes {
    pub entry: GuestbookEntry,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WhoamiRes {
    pub owner: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisitsRes {
    pub count: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub counted: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionStartRes {
    pub id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DayStat {
    pub day: String,
    pub sessions: i64,
    pub visitors: i64,
    #[serde(rename = "avgSeconds")]
    pub avg_seconds: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminStatsRes {
    pub days: Vec<DayStat>,
    pub live: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiErrorBody {
    pub error: String,
    pub message: String,
}

/// Messages reçus depuis le navigateur dans `LiveRoom`.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum ClientLiveMsg {
    Hello {
        #[serde(default)]
        name: String,
        #[serde(default)]
        model: Option<i64>,
        #[serde(default)]
        seed: Option<u64>,
    },
    P {
        #[serde(default)]
        x: f64,
        #[serde(default)]
        z: f64,
        #[serde(default)]
        y: f64,
        #[serde(default)]
        m: serde_json::Value,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeerState {
    pub id: String,
    pub name: String,
    pub model: i64,
    pub seed: u32,
    pub x: f64,
    pub z: f64,
    pub y: f64,
    pub m: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub o: Option<u8>,
}

/// Messages émis par `LiveRoom` vers les clients connectés.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum ServerLiveMsg<'a> {
    Welcome {
        id: &'a str,
        name: &'a str,
        peers: Vec<PeerState>,
    },
    Join {
        p: PeerState,
    },
    P {
        id: &'a str,
        x: f64,
        z: f64,
        y: f64,
        m: u8,
    },
    Leave {
        id: &'a str,
    },
    Full,
}
