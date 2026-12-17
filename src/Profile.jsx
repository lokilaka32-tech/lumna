import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabaseClient";
import "./Profile.css";

const initial = (value) => (value || "L").trim().charAt(0).toUpperCase();

export default function Profile({ user, onProfileUpdate, followerCount = 0, followingCount = 0 }) {
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);

  useEffect(() => {
    if (!user?.id) {
      setProfile(null); setPosts([]); setLoading(false); setPostsLoading(false);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true); setPostsLoading(true); setMessage("");
      const [profileResult, postsResult] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("posts")
          .select("id, title, body, created_at, author_id, world_id")
          .eq("author_id", user.id)
          .order("created_at", { ascending: false }),
      ]);
      if (!active) return;
      if (profileResult.error) setMessage(`Could not load profile: ${profileResult.error.message}`);
      if (postsResult.error) setMessage(`Could not load posts: ${postsResult.error.message}`);
      const loaded = profileResult.data || {
        id: user.id,
        display_name: user.user_metadata?.display_name || "",
        username: user.user_metadata?.username || "",
        bio: "",
        avatar_url: "",
      };
      setProfile(loaded);
      setDisplayName(loaded.display_name || "");
      setUsername(loaded.username || "");
      setBio(loaded.bio || "");
      setPosts(postsResult.data || []);
      setLoading(false); setPostsLoading(false);
    }
    load();
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreview(""); return; }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const nameToShow = profile?.display_name || user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] || "LUMNA member";
  const avatarUrl = avatarPreview || profile?.avatar_url || "";
  const sortedPosts = useMemo(
    () => [...posts].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)),
    [posts]
  );

  function cancelEditing() {
    setDisplayName(profile?.display_name || "");
    setUsername(profile?.username || "");
    setBio(profile?.bio || "");
    setAvatarFile(null); setEditing(false); setMessage("");
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!user?.id || saving) return;
    const cleanName = displayName.trim();
    const cleanUsername = username.trim().replace(/^@/, "").toLowerCase();
    if (!cleanName) { setMessage("Please enter your display name."); return; }
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setMessage("Username must be 3–20 characters using letters, numbers, or underscores.");
      return;
    }
    setSaving(true); setMessage("");
    try {
      let nextAvatarUrl = profile?.avatar_url || "";
      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("avatars").upload(path, avatarFile, {
          cacheControl: "3600", upsert: false, contentType: avatarFile.type,
        });
        if (uploadError) throw uploadError;
        nextAvatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await supabase.from("profiles").upsert({
        id: user.id,
        display_name: cleanName,
        username: cleanUsername,
        bio: bio.trim(),
        avatar_url: nextAvatarUrl,
      }, { onConflict: "id" }).select().single();
      if (error) throw error;
      setProfile(data); setAvatarFile(null); setEditing(false);
      setMessage("Profile updated successfully.");
      onProfileUpdate?.(data);
    } catch (error) {
      console.error("Profile update error:", error);
      setMessage(error.code === "23505"
        ? "That username is already taken. Please choose another."
        : `Could not save profile: ${error.message}`);
    } finally { setSaving(false); }
  }

  if (loading) return <div className="profile-loading">Loading your profile...</div>;

  return (
    <section className="profile-page">
      <div className="profile-cover"><span>YOUR LUMNA SPACE</span></div>
      <div className="profile-information">
        <div className="profile-avatar">
          {avatarUrl ? <img src={avatarUrl} alt={`${nameToShow}'s profile`} /> : <span>{initial(nameToShow)}</span>}
        </div>
        <div className="profile-heading">
          <div>
            <h2>{profile?.display_name || nameToShow}</h2>
            <p>@{profile?.username || "member"}</p>
          </div>
          <button type="button" className="profile-edit-button" onClick={() => {
            setMessage(""); setEditing((value) => !value);
          }}>{editing ? "Close" : "Edit profile"}</button>
        </div>
        <p className="profile-bio">{profile?.bio || "A little space to share what makes you, you."}</p>

        <div className="profile-stats">
          <div><strong>{posts.length}</strong><span>Posts</span></div>
          <div><strong>{followerCount}</strong><span>Followers</span></div>
          <div><strong>{followingCount}</strong><span>Following</span></div>
        </div>

        {editing && (
          <form className="profile-edit-form" onSubmit={saveProfile}>
            <h2>Edit your profile</h2>
            <label htmlFor="profile-photo">Profile photo</label>
            <input id="profile-photo" type="file" accept="image/*" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (!file.type.startsWith("image/")) { setMessage("Please choose an image file."); event.target.value = ""; return; }
              if (file.size > 5 * 1024 * 1024) { setMessage("Please choose an image smaller than 5 MB."); event.target.value = ""; return; }
              setAvatarFile(file); setMessage("");
            }} />
            {avatarPreview && <div className="profile-avatar-preview"><img src={avatarPreview} alt="New profile preview" /></div>}
            <label htmlFor="profile-display-name">Display name</label>
            <input id="profile-display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} required />
            <label htmlFor="profile-username">Username</label>
            <input id="profile-username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} autoComplete="username" required />
            <label htmlFor="profile-bio">Bio</label>
            <textarea id="profile-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={180} placeholder="Tell people a little about yourself..." />
            <div className="profile-form-actions">
              <button type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
              <button type="button" onClick={cancelEditing} disabled={saving}>Cancel</button>
            </div>
          </form>
        )}

        {message && <p className="profile-message" role="status">{message}</p>}

        <section className="profile-posts-section">
          <div className="profile-posts-heading"><h2>Your posts</h2><span>{posts.length} shared</span></div>
          {postsLoading ? <p className="profile-posts-empty">Loading your posts...</p> :
            sortedPosts.length === 0 ? (
              <div className="profile-posts-empty"><span>✧</span><h3>Your story starts here</h3><p>Your published LUMNA posts will appear here.</p></div>
            ) : (
              <div className="profile-posts-grid">
                {sortedPosts.map((post) => (
                  <button type="button" className="profile-post-card" key={post.id} onClick={() => setSelectedPost(post)}>
                    <span className="profile-post-date">{post.created_at ? new Date(post.created_at).toLocaleDateString() : ""}</span>
                    <strong>{post.title || "Untitled post"}</strong>
                    <p>{post.body || "No additional text."}</p>
                    <span className="profile-post-open">View post ↗</span>
                  </button>
                ))}
              </div>
            )}
        </section>
      </div>

      {selectedPost && (
        <div className="profile-post-modal" onClick={() => setSelectedPost(null)}>
          <article className="profile-post-modal-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="profile-post-modal-close" onClick={() => setSelectedPost(null)} aria-label="Close post">×</button>
            <span className="profile-post-date">{selectedPost.created_at ? new Date(selectedPost.created_at).toLocaleDateString() : ""}</span>
            <h2>{selectedPost.title || "Untitled post"}</h2>
            <p>{selectedPost.body}</p>
          </article>
        </div>
      )}
    </section>
  );
}
