use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use musee_core::protocol::{PostCommentRes, VisitsRes, WhoamiRes};
use musee_server::build_app;
use musee_server::db::Database;
use musee_server::live::LiveHub;
use musee_server::routes::{AppState, ServerConfig};
use tower::ServiceExt;

fn test_state() -> Result<AppState, Box<dyn std::error::Error>> {
    Ok(AppState {
        db: Database::open_in_memory()?,
        live: LiveHub::default(),
        config: ServerConfig {
            allowed_origins: vec!["https://musee.manech.fun".to_owned()],
            works: vec!["smartline".to_owned(), "biblio-b1".to_owned()],
            salt: "test-salt".to_owned(),
            admin_token: Some("secret-admin-token".to_owned()),
            owner_ips: vec![
                "203.0.113.42".to_owned(),
                "2a01:e0a:12:3456::/64".to_owned(),
            ],
            owner_keys: vec![],
        },
    })
}

#[tokio::test]
async fn comment_lifecycle_and_security_guards() -> Result<(), Box<dyn std::error::Error>> {
    let app = build_app(test_state()?, None);

    // 1. Rejet origine non autorisée sur POST
    let forbidden_req = Request::builder()
        .method("POST")
        .uri("/comments")
        .header("Origin", "https://evil.example")
        .header("Content-Type", "application/json")
        .body(Body::from(r#"{"work":"smartline","name":"Alice","text":"Superbe maquette","model":0,"seed":12,"elapsed":4000}"#))?;
    let res = app.clone().oneshot(forbidden_req).await?;
    assert_eq!(res.status(), StatusCode::FORBIDDEN);

    // 2. Rejet pseudo réservé (4dm1n)
    let bad_name = Request::builder()
        .method("POST")
        .uri("/comments")
        .header("Origin", "https://musee.manech.fun")
        .header("Content-Type", "application/json")
        .header("X-Real-IP", "198.51.100.1")
        .body(Body::from(r#"{"work":"smartline","name":"4dm1n","text":"Bonjour les amis","model":0,"seed":12,"elapsed":4000}"#))?;
    let res = app.clone().oneshot(bad_name).await?;
    assert_eq!(res.status(), StatusCode::UNPROCESSABLE_ENTITY);

    // 3. Publication valide + lecture + suppression avec jeton
    let good_req = Request::builder()
        .method("POST")
        .uri("/comments")
        .header("Origin", "https://musee.manech.fun")
        .header("Content-Type", "application/json")
        .header("X-Real-IP", "198.51.100.2")
        .body(Body::from(r#"{"work":"smartline","name":"Camille","text":"Très beau projet !","model":1,"seed":77,"elapsed":5200}"#))?;
    let res = app.clone().oneshot(good_req).await?;
    assert_eq!(res.status(), StatusCode::CREATED);
    let body_bytes = res.into_body().collect().await?.to_bytes();
    let posted: PostCommentRes = serde_json::from_slice(&body_bytes)?;
    assert_eq!(posted.entry.name, "Camille");

    // 4. Suppression avec mauvais jeton -> 403
    let wrong_del = Request::builder()
        .method("DELETE")
        .uri(format!("/comments/{}", posted.entry.id))
        .header("Origin", "https://musee.manech.fun")
        .header("X-Delete-Token", "0123456789abcdef0123456789abcdef")
        .body(Body::empty())?;
    assert_eq!(
        app.clone().oneshot(wrong_del).await?.status(),
        StatusCode::FORBIDDEN
    );

    // 5. Suppression avec le bon jeton -> 200
    let ok_del = Request::builder()
        .method("DELETE")
        .uri(format!("/comments/{}", posted.entry.id))
        .header("Origin", "https://musee.manech.fun")
        .header("X-Delete-Token", posted.token)
        .body(Body::empty())?;
    assert_eq!(app.clone().oneshot(ok_del).await?.status(), StatusCode::OK);

    Ok(())
}

#[tokio::test]
async fn whoami_and_unique_visits() -> Result<(), Box<dyn std::error::Error>> {
    let app = build_app(test_state()?, None);

    let owner_req = Request::builder()
        .method("GET")
        .uri("/whoami")
        .header("X-Real-IP", "2a01:e0a:12:3456::abcd")
        .body(Body::empty())?;
    let res = app.clone().oneshot(owner_req).await?;
    let bytes = res.into_body().collect().await?.to_bytes();
    let who: WhoamiRes = serde_json::from_slice(&bytes)?;
    assert!(who.owner);

    let v1 = Request::builder()
        .method("POST")
        .uri("/visits")
        .header("Origin", "https://musee.manech.fun")
        .header("X-Real-IP", "198.51.100.9")
        .body(Body::empty())?;
    let bytes1 = app
        .clone()
        .oneshot(v1)
        .await?
        .into_body()
        .collect()
        .await?
        .to_bytes();
    let r1: VisitsRes = serde_json::from_slice(&bytes1)?;
    assert_eq!(r1.count, 1);
    assert_eq!(r1.counted, Some(true));

    // Même IP -> non recomptée
    let v2 = Request::builder()
        .method("POST")
        .uri("/visits")
        .header("Origin", "https://musee.manech.fun")
        .header("X-Real-IP", "198.51.100.9")
        .body(Body::empty())?;
    let bytes2 = app
        .clone()
        .oneshot(v2)
        .await?
        .into_body()
        .collect()
        .await?
        .to_bytes();
    let r2: VisitsRes = serde_json::from_slice(&bytes2)?;
    assert_eq!(r2.count, 1);
    assert_eq!(r2.counted, Some(false));

    Ok(())
}
