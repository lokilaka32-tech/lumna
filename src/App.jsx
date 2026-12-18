import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";
import Auth from "./Auth";
import ResetPassword from "./ResetPassword";
import Profile from "./Profile";
import "./App.css";

const navigation = [
  { name: "Home", icon: "⌂" },
  { name: "Discover", icon: "⌕" },
  { name: "Saved", icon: "▣" },
  { name: "Messages", icon: "✉" },
  { name: "Notifications", icon: "♡" },
  { name: "Communities", icon: "◎" },
  { name: "Marketplace", icon: "◇" },
  { name: "Profile", icon: "◯" },
];

const suggestedWorlds = [
  { name: "Space", icon: "🚀" },
  { name: "Science", icon: "🧠" },
  { name: "Future Tech", icon: "💻" },
  { name: "Creative", icon: "🎨" },
  { name: "Music", icon: "🎵" },
  { name: "Learning", icon: "📚" },
  { name: "AI", icon: "🤖" },
  { name: "Future Earth", icon: "🌱" },
];

function App() {
  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);

  const [page, setPage] = useState("Home");
  const [discoverTab, setDiscoverTab] = useState("For You");
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [savedPostIds, setSavedPostIds] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState({});
  const [postReactions, setPostReactions] = useState([]);
  const [reactionLoading, setReactionLoading] = useState({});
  const [postComments, setPostComments] = useState([]);
  const [commentLikes, setCommentLikes] = useState([]);
  const [commentLikeLoading, setCommentLikeLoading] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentLoading, setCommentLoading] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyLoading, setReplyLoading] = useState({});
  const [replyingTo, setReplyingTo] = useState({});
  const [expandedComments, setExpandedComments] = useState({});
  const [publishing, setPublishing] = useState(false);

  const [newPost, setNewPost] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedWorld, setSelectedWorld] = useState("All");

  const [people, setPeople] = useState([]);
  const [follows, setFollows] = useState([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState("");
  const [followLoading, setFollowLoading] = useState({});

  // Messaging states
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [startingConversation, setStartingConversation] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [imageUrls, setImageUrls] = useState({});
  const [callStatus, setCallStatus] = useState("idle");
  const [callType, setCallType] = useState("audio");
  const [incomingCall, setIncomingCall] = useState(null);
  const [callMuted, setCallMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [callError, setCallError] = useState("");
  const photoInputRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const callChannelRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const callStatusRef = useRef(callStatus);
  const incomingCallRef = useRef(incomingCall);
  const offerRetryRef = useRef(null);

  useEffect(() => { callStatusRef.current = callStatus; }, [callStatus]);
  useEffect(() => { incomingCallRef.current = incomingCall; }, [incomingCall]);

  const isResetPasswordPage =
  window.location.pathname.endsWith("/reset-password");
  useEffect(() => () => {
    try { callChannelRef.current?.unsubscribe(); } catch (_) {}
    peerRef.current?.close();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Session error:", error.message);
        return;
      }

      if (mounted) {
        setSession(data.session);
        setAuthUser(data.session?.user ?? null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) {
        setSession(newSession);
        setAuthUser(newSession?.user ?? null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      setUserProfile(null);
      setPosts([]);
      setSavedPostIds([]);
      setPeople([]);
      setPeopleError("");
      setFollows([]);
      setConversations([]);
      setSelectedConversation(null);
      setMessages([]);
      return;
    }

    loadProfile();
    loadPosts();
    loadSavedPosts();
    loadPeople();
    loadFollows();
    loadConversations();
  }, [authUser]);

  // Refresh conversations periodically while logged in.
  useEffect(() => {
    if (!authUser) return;

    const timer = setInterval(() => {
      loadConversations();
    }, 10000);

    return () => clearInterval(timer);
  }, [authUser]);

  // Keep incoming-call listeners active until the signed-in user or the
  // actual set of conversation IDs changes. Conversation refreshes every
  // 10 seconds no longer tear down and recreate every Realtime channel.
  const conversationIdsKey = conversations
    .map((conversation) => conversation.id)
    .sort()
    .join("|");

  useEffect(() => {
    if (!authUser || conversations.length === 0) return undefined;

    let disposed = false;
    const channels = conversations.map((conversation) => {
      const channel = supabase.channel(`lumna-call-${conversation.id}`, {
        config: { broadcast: { self: false } },
      });

      channel.on("broadcast", { event: "offer" }, ({ payload }) => {
        console.log("LUMNA incoming offer received:", conversation.id, payload);
        if (!payload?.from || payload.from === authUser.id || !payload.offer) return;
        if (callStatusRef.current !== "idle" || incomingCallRef.current) return;

        pendingOfferRef.current = { ...payload, conversationId: conversation.id };
        setSelectedConversation(conversation);
        setIncomingCall({
          from: payload.from,
          mode: payload.mode || "audio",
          conversationId: conversation.id,
        });
      });

      channel.subscribe((status, error) => {
        if (disposed) return;
        console.log("LUMNA incoming listener status:", conversation.id, status, error || "");
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("LUMNA incoming listener failed:", conversation.id, error || status);
        }
      });
      return channel;
    });

    return () => {
      disposed = true;
      channels.forEach((channel) => {
        try { channel.unsubscribe(); } catch (_) {}
      });
    };
  }, [authUser?.id, conversationIdsKey]);

  // Refresh messages while a conversation is open.
  useEffect(() => {
    if (!selectedConversation) return;

    loadMessages(selectedConversation.id);

    const timer = setInterval(() => {
      loadMessages(selectedConversation.id, true);
    }, 5000);

    return () => clearInterval(timer);
  }, [selectedConversation?.id]);

  async function loadProfile() {
    if (!authUser) return;

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();

    if (error) {
      console.error("Profile loading error:", error.message);
      return;
    }

    setUserProfile(data);
  }

  async function loadSavedPosts() {
    if (!authUser) return;
    setSavedLoading(true);
    const { data, error } = await supabase
      .from("saved_posts")
      .select("post_id")
      .eq("user_id", authUser.id);
    if (error) {
      console.error("Saved posts loading error:", error.message);
    } else {
      setSavedPostIds((data ?? []).map((item) => item.post_id));
    }
    setSavedLoading(false);
  }

  async function toggleSavedPost(postId) {
    if (!authUser || saveLoading[postId]) return;
    setSaveLoading((current) => ({ ...current, [postId]: true }));
    const isSaved = savedPostIds.includes(postId);
    if (isSaved) {
      const { error } = await supabase
        .from("saved_posts")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", authUser.id);
      if (error) {
        alert(`Couldn't remove saved post: ${error.message}`);
      } else {
        setSavedPostIds((current) => current.filter((id) => id !== postId));
      }
    } else {
      const { error } = await supabase
        .from("saved_posts")
        .insert({ post_id: postId, user_id: authUser.id });
      if (error) {
        alert(`Couldn't save post: ${error.message}`);
      } else {
        setSavedPostIds((current) => [...current, postId]);
      }
    }
    setSaveLoading((current) => ({ ...current, [postId]: false }));
  }

  async function sharePost(post) {
const postUrl = `https://energy-luke-maintenance-listening.trycloudflare.com/#post-${post.id}`;
    const shareData = {
      title: "A post on LUMNA",
      text: post.content || "Take a look at this post on LUMNA.",
      url: postUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(postUrl);
        alert("Post link copied. Share it with your friends!");
      } else {
        window.prompt("Copy this LUMNA post link:", postUrl);
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        try {
          await navigator.clipboard.writeText(postUrl);
          alert("Post link copied. Share it with your friends!");
        } catch {
          window.prompt("Copy this LUMNA post link:", postUrl);
        }
      }
    }
  }

  async function loadPosts() {
    setPostsLoading(true);

    const { data, error } = await supabase
      .from("posts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Posts loading error:", error.message);
      setPostsLoading(false);
      return;
    }

    setPosts(data ?? []);

    const { data: commentsData, error: commentsError } = await supabase
      .from("post_comments")
      .select("id, post_id, user_id, content, created_at, parent_comment_id")
      .order("created_at", { ascending: true });

    if (commentsError) {
      console.error("Post comments loading error:", commentsError.message);
    } else {
      setPostComments(commentsData ?? []);
    }

    const { data: commentLikeData, error: commentLikeError } = await supabase
      .from("post_comment_likes")
      .select("comment_id, user_id");

    if (commentLikeError) {
      console.error("Comment likes loading error:", commentLikeError.message);
    } else {
      setCommentLikes(commentLikeData ?? []);
    }

    const { data: reactionData, error: reactionError } = await supabase
      .from("post_reactions")
      .select("post_id, user_id, reaction_type");

    if (reactionError) {
      console.error("Post reactions loading error:", reactionError.message);
    } else {
      setPostReactions(reactionData ?? []);
    }

    setPostsLoading(false);
  }

  async function togglePostReaction(postId) {
    if (!authUser || reactionLoading[postId]) return;

    const existing = postReactions.find(
      (reaction) => reaction.post_id === postId && reaction.user_id === authUser.id
    );
    setReactionLoading((current) => ({ ...current, [postId]: true }));

    if (existing) {
      const { error } = await supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", authUser.id);

      if (error) {
        alert(`Couldn't remove reaction: ${error.message}`);
      } else {
        setPostReactions((current) => current.filter(
          (reaction) => !(reaction.post_id === postId && reaction.user_id === authUser.id)
        ));
      }
    } else {
      const { data, error } = await supabase
        .from("post_reactions")
        .insert({ post_id: postId, user_id: authUser.id, reaction_type: "inspired" })
        .select("post_id, user_id, reaction_type")
        .single();

      if (error) {
        alert(`Couldn't react to this post: ${error.message}`);
      } else {
        setPostReactions((current) => [...current, data]);
      }
    }

    setReactionLoading((current) => ({ ...current, [postId]: false }));
  }

  async function addPostComment(postId) {
    const content = (commentDrafts[postId] || "").trim();
    if (!authUser || !content || commentLoading[postId]) return;

    setCommentLoading((current) => ({ ...current, [postId]: true }));
    const { data, error } = await supabase
      .from("post_comments")
      .insert({ post_id: postId, user_id: authUser.id, content })
      .select("id, post_id, user_id, content, created_at, parent_comment_id")
      .single();

    if (error) {
      alert("Couldn't add your comment: " + error.message);
    } else {
      setPostComments((current) => [...current, data]);
      setCommentDrafts((current) => ({ ...current, [postId]: "" }));
      setExpandedComments((current) => ({ ...current, [postId]: true }));
    }
    setCommentLoading((current) => ({ ...current, [postId]: false }));
  }

  async function addCommentReply(postId, commentId) {
    const key = `${postId}-${commentId}`;
    const content = (replyDrafts[key] || "").trim();
    if (!authUser || !content || replyLoading[key]) return;
    setReplyLoading((current) => ({ ...current, [key]: true }));
    const { data, error } = await supabase
      .from("post_comments")
      .insert({ post_id: postId, user_id: authUser.id, content, parent_comment_id: commentId })
      .select("id, post_id, user_id, content, created_at, parent_comment_id")
      .single();
    if (error) {
      alert("Couldn't add your reply: " + error.message);
    } else {
      setPostComments((current) => [...current, data]);
      setReplyDrafts((current) => ({ ...current, [key]: "" }));
      setReplyingTo((current) => ({ ...current, [commentId]: false }));
    }
    setReplyLoading((current) => ({ ...current, [key]: false }));
  }

  async function toggleCommentLike(commentId) {
    if (!authUser || commentLikeLoading[commentId]) return;
    const existing = commentLikes.some(
      (like) => String(like.comment_id) === String(commentId) && like.user_id === authUser.id
    );
    setCommentLikeLoading((current) => ({ ...current, [commentId]: true }));

    if (existing) {
      const { error } = await supabase
        .from("post_comment_likes")
        .delete()
        .eq("comment_id", commentId)
        .eq("user_id", authUser.id);
      if (error) {
        alert("Couldn't remove your like: " + error.message);
      } else {
        setCommentLikes((current) => current.filter(
          (like) => !(String(like.comment_id) === String(commentId) && like.user_id === authUser.id)
        ));
      }
    } else {
      const { data, error } = await supabase
        .from("post_comment_likes")
        .insert({ comment_id: commentId, user_id: authUser.id })
        .select("comment_id, user_id")
        .single();
      if (error) {
        alert("Couldn't like this comment: " + error.message);
      } else {
        setCommentLikes((current) => [...current, data]);
      }
    }
    setCommentLikeLoading((current) => ({ ...current, [commentId]: false }));
  }

  function renderPostComments(post) {
    const comments = postComments.filter((comment) => comment.post_id === post.id);
    const topLevelComments = comments.filter((comment) => !comment.parent_comment_id);
    const renderComment = (comment, isReply = false) => {
      const replies = comments.filter((item) => String(item.parent_comment_id) === String(comment.id));
      const replyKey = `${post.id}-${comment.id}`;
      return (
        <div className={`comment-item${isReply ? " comment-reply" : ""}`} key={comment.id}>
          <strong>{comment.user_id === authUser.id ? displayName : "LUMNA member"}</strong>
          <p>{comment.content}</p>
          <small>{new Date(comment.created_at).toLocaleString()}</small>
          <div className="comment-actions">
            <button
              type="button"
              className={`comment-like-button${commentLikes.some((like) => String(like.comment_id) === String(comment.id) && like.user_id === authUser.id) ? " liked" : ""}`}
              onClick={() => toggleCommentLike(comment.id)}
              disabled={Boolean(commentLikeLoading[comment.id])}
              aria-label="Like comment"
            >
              {commentLikes.some((like) => String(like.comment_id) === String(comment.id) && like.user_id === authUser.id) ? "♥" : "♡"}
              <span>{commentLikes.filter((like) => String(like.comment_id) === String(comment.id)).length}</span>
            </button>
          </div>
          {!isReply && (
            <button type="button" className="comment-reply-button"
              onClick={() => setReplyingTo((current) => ({ ...current, [comment.id]: !current[comment.id] }))}>
              Reply
            </button>
          )}
          {replyingTo[comment.id] && (
            <form className="comment-form comment-reply-form"
              onSubmit={(event) => { event.preventDefault(); addCommentReply(post.id, comment.id); }}>
              <input value={replyDrafts[replyKey] || ""}
                onChange={(event) => setReplyDrafts((current) => ({ ...current, [replyKey]: event.target.value.slice(0, 500) }))}
                placeholder="Write a reply..." maxLength={500} aria-label="Write a reply" />
              <button type="submit" disabled={!(replyDrafts[replyKey] || "").trim() || Boolean(replyLoading[replyKey])}>
                {replyLoading[replyKey] ? "Sending..." : "Send"}
              </button>
            </form>
          )}
          {replies.map((reply) => renderComment(reply, true))}
        </div>
      );
    };
    return (
      <div className="post-comments">
        <button type="button" className="comments-toggle"
          onClick={() => setExpandedComments((current) => ({ ...current, [post.id]: !current[post.id] }))}>
          {expandedComments[post.id] ? "Hide comments" : "View comments"} ({topLevelComments.length})
        </button>
        {expandedComments[post.id] && (
          <div className="comments-panel">
            {topLevelComments.length === 0
              ? <p className="comments-empty">No comments yet. Start the conversation.</p>
              : topLevelComments.map((comment) => renderComment(comment))}
            <form className="comment-form" onSubmit={(event) => { event.preventDefault(); addPostComment(post.id); }}>
              <input value={commentDrafts[post.id] || ""}
                onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value.slice(0, 500) }))}
                placeholder="Write a comment..." maxLength={500} aria-label="Write a comment" />
              <button type="submit" disabled={!(commentDrafts[post.id] || "").trim() || Boolean(commentLoading[post.id])}>
                {commentLoading[post.id] ? "Posting..." : "Send"}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  async function loadPeople() {
    if (!authUser) {
      setPeople([]);
      setPeopleLoading(false);
      return;
    }

    setPeopleLoading(true);
    setPeopleError("");

    try {
      // Read the profiles table without relying on a fixed column list.
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .neq("id", authUser.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setPeople(data ?? []);
    } catch (error) {
      console.error("People loading error:", error);
      setPeopleError(error.message || "Could not load members.");
      setPeople([]);
    } finally {
      setPeopleLoading(false);
    }
  }

  async function loadFollows() {
    const { data, error } = await supabase
      .from("follows")
      .select("follower_id, following_id");

    if (error) {
      console.error("Follows loading error:", error.message);
      return;
    }

    setFollows(data ?? []);
  }

  async function toggleFollow(personId) {
    if (!authUser || followLoading[personId]) return;

    const alreadyFollowing = follows.some(
      (follow) =>
        follow.follower_id === authUser.id &&
        follow.following_id === personId
    );

    setFollowLoading((current) => ({
      ...current,
      [personId]: true,
    }));

    if (alreadyFollowing) {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", authUser.id)
        .eq("following_id", personId);

      if (error) {
        alert("Could not unfollow this user: " + error.message);
      } else {
        setFollows((current) =>
          current.filter(
            (follow) =>
              !(
                follow.follower_id === authUser.id &&
                follow.following_id === personId
              )
          )
        );
      }
    } else {
      const { data, error } = await supabase
        .from("follows")
        .insert({
          follower_id: authUser.id,
          following_id: personId,
        })
        .select("follower_id, following_id")
        .single();

      if (error) {
        alert("Could not follow this user: " + error.message);
      } else {
        setFollows((current) => [...current, data]);
      }
    }

    setFollowLoading((current) => ({
      ...current,
      [personId]: false,
    }));
  }

  // Check whether two users follow each other.
  function areMutualFollowers(personId) {
    const currentFollows = follows.some(
      (follow) =>
        follow.follower_id === authUser.id &&
        follow.following_id === personId
    );

    const otherFollows = follows.some(
      (follow) =>
        follow.follower_id === personId &&
        follow.following_id === authUser.id
    );

    return currentFollows && otherFollows;
  }

  // Load all conversations belonging to the current user.
  async function loadConversations() {
    if (!authUser) return;

    const { data, error } = await supabase
      .from("conversations")
      .select("*")
      .or(
        `user_one.eq.${authUser.id},user_two.eq.${authUser.id}`
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Conversations loading error:", error.message);
      return;
    }

    const conversationRows = data ?? [];

    const otherIds = [
      ...new Set(
        conversationRows.map((conversation) =>
          conversation.user_one === authUser.id
            ? conversation.user_two
            : conversation.user_one
        )
      ),
    ];

    let profiles = [];

    if (otherIds.length > 0) {
      const { data: profileData, error: profileError } =
        await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", otherIds);

      if (profileError) {
        console.error("Conversation profiles error:", profileError.message);
      } else {
        profiles = profileData ?? [];
      }
    }

    const enriched = conversationRows.map((conversation) => {
      const otherId =
        conversation.user_one === authUser.id
          ? conversation.user_two
          : conversation.user_one;

      return {
        ...conversation,
        otherUser: profiles.find((profile) => profile.id === otherId),
      };
    });

    setConversations(enriched);
  }

  // Start a conversation or open an existing one.
  async function startConversation(person) {
    if (!authUser || startingConversation) return;

    if (!areMutualFollowers(person.id)) {
      alert("You must follow each other before starting a conversation.");
      return;
    }

    setStartingConversation(true);

    try {
      // Store each pair in a consistent order so the same two users
      // cannot accidentally create separate conversations.
      const [userOne, userTwo] = [authUser.id, person.id].sort();

      const { data: existing, error: existingError } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_one", userOne)
        .eq("user_two", userTwo)
        .maybeSingle();

      if (existingError) throw existingError;

      let conversation = existing;

      if (!conversation) {
        const { data: created, error: createError } = await supabase
          .from("conversations")
          .insert({
            user_one: userOne,
            user_two: userTwo,
          })
          .select()
          .single();

        if (createError) throw createError;
        conversation = created;
      }

      setSelectedConversation({
        ...conversation,
        otherUser: person,
      });

      await loadConversations();

      setMessages([]);
      setMessageText("");
      setPage("Messages");
    } catch (error) {
      console.error("Start conversation error:", error);
      alert("Could not start conversation: " + error.message);
    } finally {
      setStartingConversation(false);
    }
  }

  // Load messages for the selected conversation.
  async function loadMessages(conversationId, silent = false) {
    if (!conversationId) return;

    if (!silent) setMessagesLoading(true);

    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Messages loading error:", error.message);
      if (!silent) setMessagesLoading(false);
      return;
    }

    setMessages(data ?? []);
    setMessagesLoading(false);
  }

  // Send a message.
  async function sendMessage(event) {
    event.preventDefault();

    const content = messageText.trim();

    if (!content || !selectedConversation || sendingMessage) return;

    setSendingMessage(true);

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: selectedConversation.id,
        sender_id: authUser.id,
        receiver_id: selectedConversation.otherUser.id,
        content,
      })
      .select()
      .single();

    if (error) {
      alert("Could not send message: " + error.message);
    } else {
      setMessages((current) => [...current, data]);
      setMessageText("");
      loadConversations();
    }

    setSendingMessage(false);
  }

  async function sendPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedConversation || !authUser) return;
    if (!file.type.startsWith("image/")) {
      alert("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Please choose an image smaller than 5 MB.");
      return;
    }
    setUploadingPhoto(true);
    try {
      const path = `${selectedConversation.id}/${authUser.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: uploadError } = await supabase.storage
        .from("chat-photos").upload(path, file, { upsert: false });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("messages").insert({
        conversation_id: selectedConversation.id,
        sender_id: authUser.id,
        receiver_id: selectedConversation.otherUser.id,
        content: "Photo",
        message_type: "image",
        media_path: path,
      }).select().single();
      if (error) throw error;
      setMessages((current) => [...current, data]);
      loadConversations();
    } catch (error) {
      console.error("Photo message error:", error);
      alert("Could not send photo: " + error.message);
    } finally {
      setUploadingPhoto(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadPrivateImage(message) {
      if (!message.media_path || imageUrls[message.id]) return;
      const { data, error } = await supabase.storage
        .from("chat-photos").createSignedUrl(message.media_path, 3600);
      if (!error && data?.signedUrl && active) {
        setImageUrls((current) => ({ ...current, [message.id]: data.signedUrl }));
      }
    }
    messages.filter((message) => message.message_type === "image").forEach(loadPrivateImage);
    return () => { active = false; };
  }, [messages, imageUrls]);

  function closeCall() {
    if (offerRetryRef.current) {
      clearInterval(offerRetryRef.current);
      offerRetryRef.current = null;
    }
    try { callChannelRef.current?.unsubscribe(); } catch (_) {}
    callChannelRef.current = null;
    if (peerRef.current) {
      peerRef.current.ontrack = null;
      peerRef.current.onicecandidate = null;
      peerRef.current.close();
      peerRef.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCallStatus("idle");
    setIncomingCall(null);
    setCallError("");
    setCallMuted(false);
    setCameraEnabled(true);
  }

  async function createCallPeer(conversation, mode) {
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    peerRef.current = peer;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mode === "video",
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
    };
    peer.onicecandidate = (event) => {
      if (event.candidate) callChannelRef.current?.send({
        type: "broadcast", event: "ice", payload: { candidate: event.candidate },
      });
    };
    peer.onconnectionstatechange = () => {
      if (["failed", "disconnected", "closed"].includes(peer.connectionState)) {
        setCallError("Connection interrupted. You can end the call and try again.");
      }
    };
    return peer;
  }

  async function prepareCallChannel(conversation, isCaller, mode) {
    const channel = supabase.channel(`lumna-call-${conversation.id}`, {
      config: { broadcast: { self: false } },
    });
    callChannelRef.current = channel;
    channel.on("broadcast", { event: "offer" }, async ({ payload }) => {
      if (!isCaller && payload?.from !== authUser.id) {
        pendingOfferRef.current = payload;
        setIncomingCall({ from: payload.from, mode: payload.mode || "audio" });
      }
    });
    channel.on("broadcast", { event: "answer" }, async ({ payload }) => {
      if (isCaller && peerRef.current && payload?.answer) {
        await peerRef.current.setRemoteDescription(payload.answer);
        setCallStatus("active");
      }
    });
    channel.on("broadcast", { event: "ice" }, async ({ payload }) => {
      if (peerRef.current && payload?.candidate) {
        try { await peerRef.current.addIceCandidate(payload.candidate); } catch (error) { console.warn(error); }
      }
    });
    channel.on("broadcast", { event: "hangup" }, () => closeCall());
    await new Promise((resolve, reject) => {
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error("Could not connect call signaling. Check Supabase Realtime settings."));
      });
    });
    if (isCaller) {
      const peer = await createCallPeer(conversation, mode);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const offerPayload = { from: authUser.id, mode, offer: peer.localDescription };
      await channel.send({ type: "broadcast", event: "offer", payload: offerPayload });
      if (offerRetryRef.current) clearInterval(offerRetryRef.current);
      let attempts = 0;
      offerRetryRef.current = setInterval(() => {
        if (callStatusRef.current !== "connecting" || attempts >= 7) {
          clearInterval(offerRetryRef.current);
          offerRetryRef.current = null;
          return;
        }
        attempts += 1;
        channel.send({ type: "broadcast", event: "offer", payload: offerPayload });
      }, 900);
    }
  }

  async function startCall(mode) {
    if (!selectedConversation || callStatus !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCallError("Camera and microphone access requires HTTPS or localhost.");
      setCallStatus("error");
      return;
    }
    setCallType(mode);
    setCallStatus("connecting");
    setCallError("");
    try {
      await prepareCallChannel(selectedConversation, true, mode);
    } catch (error) {
      console.error("Call start error:", error);
      const message = error.message || "Could not start the call.";
      closeCall();
      setCallError(message);
      setCallStatus("error");
    }
  }

  async function acceptCall() {
    const offerData = pendingOfferRef.current;
    if (!offerData || !selectedConversation) return;
    const mode = offerData.mode || "audio";
    setCallType(mode);
    setIncomingCall(null);
    setCallStatus("connecting");
    try {
      const channel = supabase.channel(`lumna-call-${selectedConversation.id}`, {
        config: { broadcast: { self: false } },
      });
      callChannelRef.current = channel;
      channel.on("broadcast", { event: "ice" }, async ({ payload }) => {
        if (peerRef.current && payload?.candidate) {
          try { await peerRef.current.addIceCandidate(payload.candidate); } catch (error) { console.warn(error); }
        }
      });
      channel.on("broadcast", { event: "hangup" }, () => closeCall());
      await new Promise((resolve, reject) => channel.subscribe((status) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error("Could not connect call signaling."));
      }));
      const peer = await createCallPeer(selectedConversation, mode);
      await peer.setRemoteDescription(offerData.offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await channel.send({ type: "broadcast", event: "answer", payload: { answer: peer.localDescription } });
      setCallStatus("active");
      pendingOfferRef.current = null;
    } catch (error) {
      console.error("Accept call error:", error);
      const message = error.message || "Could not answer the call.";
      closeCall();
      setCallError(message);
      setCallStatus("error");
    }
  }

  function endCall() {
    callChannelRef.current?.send({ type: "broadcast", event: "hangup", payload: { from: authUser?.id } });
    closeCall();
  }

  function toggleMute() {
    const next = !callMuted;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setCallMuted(next);
  }

  function toggleCamera() {
    const next = !cameraEnabled;
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = next; });
    setCameraEnabled(next);
  }

  async function publishPost(event) {
    event.preventDefault();

    const content = newPost.trim();

    if (!content || !authUser) return;

    setPublishing(true);

    const { data, error } = await supabase
      .from("posts")
      .insert({
        user_id: authUser.id,
        content,
      })
      .select()
      .single();

    if (error) {
      alert(error.message);
      setPublishing(false);
      return;
    }

    setPosts((currentPosts) => [data, ...currentPosts]);
    setNewPost("");
    setShowCreate(false);
    setPublishing(false);
  }

  async function deletePost(postId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this post?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", postId);

    if (error) {
      alert(error.message);
      return;
    }

    setPosts((currentPosts) =>
      currentPosts.filter((post) => post.id !== postId)
    );
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    setSession(null);
    setAuthUser(null);
    setUserProfile(null);
    setPosts([]);
    setPeople([]);
    setFollows([]);
    setConversations([]);
    setSelectedConversation(null);
    setMessages([]);
    setPage("Home");
  }

  function handleProfileUpdate(updatedProfile) {
    setUserProfile(updatedProfile);
  }

  if (isResetPasswordPage) {
    return <ResetPassword />;
  }

  if (!session || !authUser) {
    return (
      <Auth
        onLogin={(user) => {
          setAuthUser(user);
        }}
      />
    );
  }

  const displayName =
    userProfile?.display_name ||
    authUser.user_metadata?.display_name ||
    authUser.email?.split("@")[0] ||
    "LUMNA User";

  const username =
    userProfile?.username ||
    authUser.user_metadata?.username ||
    "user";

  const avatarUrl = userProfile?.avatar_url || null;

  const followerCount = follows.filter(
    (follow) => follow.following_id === authUser.id
  ).length;

  const followingCount = follows.filter(
    (follow) => follow.follower_id === authUser.id
  ).length;

  const filteredPeople = people.filter((person) => {
    const query = search.toLowerCase();

    return (
      (person.display_name || "").toLowerCase().includes(query) ||
      (person.username || "").toLowerCase().includes(query)
    );
  });

  const filteredPosts =
    selectedWorld === "All"
      ? posts
      : posts.filter((post) => post.world === selectedWorld);

  return (
    <div className="app-container">
      <aside className={`sidebar ${showMobileMenu ? "mobile-open" : ""}`}>
        <div className="brand">
          <h1>LUMNA</h1>
          <span>YOUR SPACE, YOUR STORY</span>
        </div>

        <button
          className="create-button"
          onClick={() => setShowCreate(true)}
        >
          + Create
        </button>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${page === item.name ? "active" : ""}`}
              onClick={() => {
                setPage(item.name);
                setShowMobileMenu(false);
                if (item.name === "Messages") loadConversations();
              }}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-worlds">
          <h3>YOUR WORLDS</h3>

          {suggestedWorlds.map((world) => (
            <button
              key={world.name}
              className="world-item"
              onClick={() => {
                setSelectedWorld(world.name);
                setPage("Home");
              }}
            >
              <span>{world.icon}</span>
              {world.name}
            </button>
          ))}
        </div>

        <div className="sidebar-bottom">
          <button
            className="profile-summary"
            onClick={() => setPage("Profile")}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" />
            ) : (
              <div className="avatar-placeholder">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div>
              <strong>{displayName}</strong>
              <span>@{username}</span>
            </div>
          </button>

          <button className="logout-button" onClick={logout}>
            Log out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button
            className="mobile-menu-button"
            onClick={() => setShowMobileMenu(!showMobileMenu)}
          >
            ☰
          </button>

          <div className="search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search LUMNA..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <button
            className="top-create-button"
            onClick={() => setShowCreate(true)}
          >
            + Create
          </button>
        </header>

        {page === "Profile" ? (
          <Profile
            user={authUser}
            onProfileUpdate={handleProfileUpdate}
            followerCount={followerCount}
            followingCount={followingCount}
          />
        ) : page === "Messages" ? (
          <section className="messages-page">
            <div className="messages-heading">
              <p className="eyebrow">YOUR PRIVATE SPACE</p>
              <h2>Messages</h2>
              <p>Connect privately with your people.</p>
            </div>

            <div className="messages-layout">
              <div className="conversation-panel">
                <div className="conversation-panel-heading">
                  <h3>Conversations</h3>
                  <button onClick={loadConversations}>↻</button>
                </div>

                {conversations.length === 0 ? (
                  <div className="messages-empty">
                    <span>✉</span>
                    <p>No conversations yet.</p>
                    <button onClick={() => setPage("Discover")}>
                      Discover people
                    </button>
                  </div>
                ) : (
                  conversations.map((conversation) => {
                    const other = conversation.otherUser;

                    return (
                      <button
                        className={`conversation-item ${
                          selectedConversation?.id === conversation.id
                            ? "selected"
                            : ""
                        }`}
                        key={conversation.id}
                        onClick={() => {
                          setSelectedConversation(conversation);
                          setMessages([]);
                        }}
                      >
                        {other?.avatar_url ? (
                          <img
                            src={other.avatar_url}
                            alt="Profile"
                            className="conversation-avatar"
                          />
                        ) : (
                          <div className="conversation-avatar placeholder">
                            {(other?.display_name || "L")
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                        )}

                        <div className="conversation-user-info">
                          <strong>
                            {other?.display_name || "LUMNA member"}
                          </strong>
                          <span>@{other?.username || "member"}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="chat-panel">
                {!selectedConversation ? (
                  <div className="chat-welcome">
                    <span>✧</span>
                    <h3>Your conversations live here.</h3>
                    <p>Select a conversation or discover someone new.</p>
                    <button onClick={() => setPage("Discover")}>
                      Find people
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="chat-header">
                      {selectedConversation.otherUser?.avatar_url ? (
                        <img
                          src={selectedConversation.otherUser.avatar_url}
                          alt="Profile"
                        />
                      ) : (
                        <div className="conversation-avatar placeholder">
                          {(selectedConversation.otherUser?.display_name || "L")
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                      )}

                      <div>
                        <strong>
                          {selectedConversation.otherUser?.display_name ||
                            "LUMNA member"}
                        </strong>
                        <span>
                          @
                          {selectedConversation.otherUser?.username ||
                            "member"}
                        </span>
                      </div>
                      <div className="chat-call-actions">
                        <button type="button" onClick={() => startCall("audio")} disabled={callStatus !== "idle"} title="Voice call">☎</button>
                        <button type="button" onClick={() => startCall("video")} disabled={callStatus !== "idle"} title="Video call">▣</button>
                      </div>
                    </div>

                    <div className="chat-messages">
                      {messagesLoading ? (
                        <p className="messages-empty">Loading messages...</p>
                      ) : messages.length === 0 ? (
                        <div className="chat-welcome">
                          <span>♡</span>
                          <h3>Start your conversation.</h3>
                          <p>Send the first message.</p>
                        </div>
                      ) : (
                        messages.map((message) => (
                          <div
                            key={message.id}
                            className={`message-bubble ${
                              message.sender_id === authUser.id
                                ? "own-message"
                                : "other-message"
                            }`}
                          >
                            {message.message_type === "image" ? (
                              imageUrls[message.id] ? (
                                <a href={imageUrls[message.id]} target="_blank" rel="noreferrer">
                                  <img className="chat-photo" src={imageUrls[message.id]} alt="Shared photo" />
                                </a>
                              ) : <p>Loading photo...</p>
                            ) : <p>{message.content}</p>}
                            <time>
                              {new Date(message.created_at).toLocaleTimeString(
                                [],
                                { hour: "2-digit", minute: "2-digit" }
                              )}
                            </time>
                          </div>
                        ))
                      )}
                    </div>

                    <form className="message-form" onSubmit={sendMessage}>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={sendPhoto}
                      />
                      <button type="button" className="attach-photo-button" onClick={() => photoInputRef.current?.click()} disabled={uploadingPhoto} title="Share a photo">
                        {uploadingPhoto ? "…" : "＋"}
                      </button>
                      <input
                        type="text"
                        placeholder="Write a message..."
                        value={messageText}
                        onChange={(event) =>
                          setMessageText(event.target.value)
                        }
                        maxLength={2000}
                      />

                      <button
                        type="submit"
                        disabled={sendingMessage || !messageText.trim()}
                      >
                        {sendingMessage ? "Sending..." : "Send"}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </section>
        ) : page === "Discover" ? (
          <section className="feed-section discover-page">
            <div className="welcome-section discover-welcome">
              <p className="eyebrow">A LITTLE INSPIRATION EVERY DAY</p>
              <h2>Explore what moves you.</h2>
              <p>Find new ideas, meet people, and discover conversations across LUMNA.</p>
            </div>

            <div className="discover-tabs" role="tablist" aria-label="Explore sections">
              {["For You", "Trending", "People", "Worlds"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={discoverTab === tab}
                  className={discoverTab === tab ? "active" : ""}
                  onClick={() => setDiscoverTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            {discoverTab === "People" ? (
              <>
                <div className="feed-heading">
                  <h2>People you may like</h2>
                  <button type="button" onClick={() => { loadPeople(); loadFollows(); }}>
                    Refresh
                  </button>
                </div>

                {peopleLoading ? (
                  <p className="empty-message">Finding people...</p>
                ) : peopleError ? (
                  <div className="empty-feed">
                    <span>!</span>
                    <h3>We couldn't load people.</h3>
                    <p>{peopleError}</p>
                    <button type="button" onClick={loadPeople}>Try again</button>
                  </div>
                ) : filteredPeople.length === 0 ? (
                  <div className="empty-feed">
                    <span>✧</span>
                    <h3>{search.trim() ? "No matching people found." : "No people found yet."}</h3>
                    <p>{search.trim() ? "Try another name or username." : "New members will appear here when they join LUMNA."}</p>
                  </div>
                ) : (
                  <div className="people-grid">
                    {filteredPeople.map((person) => {
                      const isFollowing = follows.some(
                        (follow) => follow.follower_id === authUser.id && follow.following_id === person.id
                      );
                      const mutual = areMutualFollowers(person.id);
                      const personFollowers = follows.filter((follow) => follow.following_id === person.id).length;
                      const personFollowing = follows.filter((follow) => follow.follower_id === person.id).length;

                      return (
                        <article className="person-card" key={person.id}>
                          <div className="person-avatar">
                            {person.avatar_url ? (
                              <img src={person.avatar_url} alt={person.display_name || "Member"} />
                            ) : (
                              <span>{(person.display_name || person.username || "L").charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          <h3>{person.display_name || "LUMNA member"}</h3>
                          <p className="person-username">@{person.username || "member"}</p>
                          <p className="person-bio">{person.bio || "A new member of the LUMNA community."}</p>
                          <div className="person-stats">
                            <span><strong>{personFollowers}</strong> Followers</span>
                            <span><strong>{personFollowing}</strong> Following</span>
                          </div>
                          <button
                            className={`follow-button ${isFollowing ? "following" : ""}`}
                            onClick={() => toggleFollow(person.id)}
                            disabled={Boolean(followLoading[person.id])}
                          >
                            {followLoading[person.id] ? "Please wait..." : isFollowing ? "Following" : "Follow"}
                          </button>
                          {mutual && (
                            <button
                              className="person-message-button"
                              onClick={() => startConversation(person)}
                              disabled={startingConversation}
                            >
                              Message
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            ) : discoverTab === "Worlds" ? (
              <div className="discover-worlds">
                <div className="feed-heading">
                  <h2>Explore your interests</h2>
                </div>
                <div className="discover-world-grid">
                  {[
                    ...suggestedWorlds,
                    { name: "Fashion", icon: "✧" },
                    { name: "Photography", icon: "◎" },
                    { name: "Books", icon: "▤" },
                    { name: "Wellness", icon: "♡" },
                  ].map((world) => (
                    <button
                      type="button"
                      className="discover-world-card"
                      key={world.name}
                      onClick={() => { setSelectedWorld(world.name); setPage("Home"); }}
                    >
                      <span>{world.icon}</span>
                      <strong>{world.name}</strong>
                      <small>Explore this world</small>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="feed-heading">
                  <h2>{discoverTab === "Trending" ? "Popular conversations" : "Fresh from the community"}</h2>
                  <button type="button" onClick={loadPosts}>Refresh</button>
                </div>
                {postsLoading ? (
                  <p className="empty-message">Loading posts...</p>
                ) : (
                  (() => {
                    const explorePosts = [...posts]
                      .filter((post) => !search.trim() || (post.content || "").toLowerCase().includes(search.toLowerCase()))
                      .sort((a, b) => {
                        if (discoverTab !== "Trending") {
                          return new Date(b.created_at) - new Date(a.created_at);
                        }
                        const score = (post) => {
                          const reactions = postReactions.filter((item) => item.post_id === post.id).length;
                          const ageHours = Math.max(0, (Date.now() - new Date(post.created_at).getTime()) / 3600000);
                          return reactions * 5 + 24 / (ageHours + 2);
                        };
                        return score(b) - score(a);
                      });
                    return explorePosts.length === 0 ? (
                      <div className="empty-feed">
                        <span>✧</span>
                        <h3>{search.trim() ? "No matching posts." : "The conversation starts here."}</h3>
                        <p>{search.trim() ? "Try a different search." : "When people share on LUMNA, their posts will appear here."}</p>
                      </div>
                    ) : (
                      <div className="posts-list">
                        {explorePosts.map((post) => (
                          <article className="post-card" id={`post-${post.id}`} key={post.id}>
                            <div className="post-header">
                              <div className="post-avatar">
                                {(post.user_id === authUser.id ? displayName : "L").charAt(0).toUpperCase()}
                              </div>
                              <div className="post-author">
                                <strong>{post.user_id === authUser.id ? displayName : "LUMNA member"}</strong>
                                <span>{new Date(post.created_at).toLocaleString()}</span>
                              </div>
                              {post.user_id === authUser.id && (
                                <button className="delete-post-button" onClick={() => deletePost(post.id)}>Delete</button>
                              )}
                            </div>
                            <p className="post-content">{post.content}</p>
                            <div className="post-actions">
                              <button
                                type="button"
                                className={postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "reaction-active" : ""}
                                onClick={() => togglePostReaction(post.id)}
                                disabled={Boolean(reactionLoading[post.id])}
                              >
                                {postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "♥ Inspired" : "♡ Inspire"}
                                {" "}{postReactions.filter((reaction) => reaction.post_id === post.id).length}
                              </button>
                              <button type="button" className={savedPostIds.includes(post.id) ? "saved-post-active" : ""} onClick={() => toggleSavedPost(post.id)} disabled={Boolean(saveLoading[post.id])}>
                                {savedPostIds.includes(post.id) ? "▣ Saved" : "▢ Save"}
                              </button>
                              <button type="button" className="share-post-button" onClick={() => sharePost(post)}>↗ Share</button>
                              <button type="button" onClick={() => setDiscoverTab("People")}>♡ Connect</button>
                              <button type="button" onClick={() => setPage("Messages")}>◯ Messages</button>
                            </div>
                            {renderPostComments(post)}
                          </article>
                        ))}
                      </div>
                    );
                  })()
                )}
              </>
            )}
          </section>
        ) : page === "Saved" ? (
          <section className="feed-section saved-page">
            <div className="welcome-section">
              <p className="eyebrow">YOUR PRIVATE COLLECTION</p>
              <h2>Saved posts.</h2>
              <p>Only you can see the posts you save.</p>
            </div>
            {savedLoading ? (
              <p className="empty-message">Loading saved posts...</p>
            ) : posts.filter((post) => savedPostIds.includes(post.id)).length === 0 ? (
              <div className="empty-feed">
                <span>▢</span>
                <h3>Your collection is waiting.</h3>
                <p>Save posts you want to come back to, and they will appear here.</p>
                <button type="button" onClick={() => setPage("Discover")}>Explore posts</button>
              </div>
            ) : (
              <div className="posts-list">
                {posts.filter((post) => savedPostIds.includes(post.id)).map((post) => (
                  <article className="post-card" id={`post-${post.id}`} key={post.id}>
                    <div className="post-header">
                      <div className="post-avatar">{(post.user_id === authUser.id ? displayName : "L").charAt(0).toUpperCase()}</div>
                      <div className="post-author">
                        <strong>{post.user_id === authUser.id ? displayName : "LUMNA member"}</strong>
                        <span>{new Date(post.created_at).toLocaleString()}</span>
                      </div>
                      <button type="button" className="delete-post-button" onClick={() => toggleSavedPost(post.id)} disabled={Boolean(saveLoading[post.id])}>Remove</button>
                    </div>
                    <p className="post-content">{post.content}</p>
                    <div className="post-actions">
                      <button type="button" className={postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "reaction-active" : ""} onClick={() => togglePostReaction(post.id)} disabled={Boolean(reactionLoading[post.id])}>
                        {postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "♥ Inspired" : "♡ Inspire"}{" "}{postReactions.filter((reaction) => reaction.post_id === post.id).length}
                      </button>
                      <button type="button" onClick={() => setExpandedComments((current) => ({ ...current, [post.id]: !current[post.id] }))}>◯ Comment ({postComments.filter((comment) => comment.post_id === post.id).length})</button>
                      <button type="button" className="share-post-button" onClick={() => sharePost(post)}>↗ Share</button>
                    </div>
                    {renderPostComments(post)}
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : page === "Home" ? (
          <section className="feed-section">
            <div className="welcome-section">
              <p className="eyebrow">WELCOME TO YOUR UNIVERSE</p>
              <h2>Your world. Your people. Your story.</h2>
              <p>
                Discover ideas, share moments, and connect with
                people who inspire you.
              </p>
            </div>

            <div className="stories-section">
              <h3>Stories</h3>
              <div className="stories-list">
                <button
                  className="story-item add-story"
                  onClick={() => setShowCreate(true)}
                >
                  <span>+</span>
                  <small>Your story</small>
                </button>

                <div className="story-item">
                  <span>✦</span>
                  <small>Discover</small>
                </div>

                <div className="story-item">
                  <span>♡</span>
                  <small>Inspiration</small>
                </div>
              </div>
            </div>

            <div className="feed-heading">
              <h2>Your Feed</h2>

              <select
                value={selectedWorld}
                onChange={(event) => setSelectedWorld(event.target.value)}
              >
                <option value="All">All worlds</option>
                {suggestedWorlds.map((world) => (
                  <option key={world.name} value={world.name}>
                    {world.name}
                  </option>
                ))}
              </select>
            </div>

            {postsLoading ? (
              <p className="empty-message">Loading posts...</p>
            ) : filteredPosts.length === 0 ? (
              <div className="empty-feed">
                <span>✧</span>
                <h3>Your universe is waiting.</h3>
                <p>Be the first to share something with LUMNA.</p>
                <button onClick={() => setShowCreate(true)}>
                  Create your first post
                </button>
              </div>
            ) : (
              <div className="posts-list">
                {filteredPosts.map((post) => (
                  <article className="post-card" id={`post-${post.id}`} key={post.id}>
                    <div className="post-header">
                      <div className="post-avatar">
                        {displayName.charAt(0).toUpperCase()}
                      </div>

                      <div className="post-author">
                        <strong>
                          {post.user_id === authUser.id
                            ? displayName
                            : "LUMNA member"}
                        </strong>
                        <span>
                          {new Date(post.created_at).toLocaleString()}
                        </span>
                      </div>

                      {post.user_id === authUser.id && (
                        <button
                          className="delete-post-button"
                          onClick={() => deletePost(post.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>

                    <p className="post-content">{post.content}</p>

                    <div className="post-actions">
                      <button
                        type="button"
                        className={postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "reaction-active" : ""}
                        onClick={() => togglePostReaction(post.id)}
                        disabled={Boolean(reactionLoading[post.id])}
                      >
                        {postReactions.some((reaction) => reaction.post_id === post.id && reaction.user_id === authUser.id) ? "♥ Inspired" : "♡ Inspire"}
                        {" "}{postReactions.filter((reaction) => reaction.post_id === post.id).length}
                      </button>
                      <button type="button" className={savedPostIds.includes(post.id) ? "saved-post-active" : ""} onClick={() => toggleSavedPost(post.id)} disabled={Boolean(saveLoading[post.id])}>
                        {savedPostIds.includes(post.id) ? "▣ Saved" : "▢ Save"}
                      </button>
                      <button type="button" onClick={() => setExpandedComments((current) => ({ ...current, [post.id]: !current[post.id] }))}>◯ Comment ({postComments.filter((comment) => comment.post_id === post.id).length})</button>
                      <button type="button" className="share-post-button" onClick={() => sharePost(post)}>↗ Share</button>
                    </div>
                    {renderPostComments(post)}
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="coming-soon">
            <span>✧</span>
            <h2>{page}</h2>
            <p>This part of LUMNA is coming soon.</p>
            <button onClick={() => setPage("Home")}>
              Back to Home
            </button>
          </section>
        )}
      </main>

      <aside className="right-sidebar">
        <div className="right-card">
          <h3>Your community</h3>
          <p>
            <strong>{followerCount}</strong> followers ·{" "}
            <strong>{followingCount}</strong> following
          </p>
          <button onClick={() => setPage("Discover")}>
            Find people
          </button>
        </div>

        <div className="right-card">
          <h3>Popular Worlds</h3>

          {suggestedWorlds.slice(0, 4).map((world) => (
            <button
              className="popular-world"
              key={world.name}
              onClick={() => {
                setSelectedWorld(world.name);
                setPage("Home");
              }}
            >
              <span>{world.icon}</span>
              {world.name}
            </button>
          ))}
        </div>
      </aside>

      {incomingCall && callStatus === "idle" && (
        <div className="call-overlay">
          <div className="call-card">
            <h2>Incoming {incomingCall.mode === "video" ? "video" : "voice"} call</h2>
            <p>{selectedConversation?.otherUser?.display_name || "Your contact"} is calling you.</p>
            <button onClick={acceptCall}>Accept</button>
            <button onClick={() => { pendingOfferRef.current = null; setIncomingCall(null); }}>Decline</button>
          </div>
        </div>
      )}

      {callStatus !== "idle" && (
        <div className="call-overlay">
          <div className="call-card call-active-card">
            <h2>{callStatus === "connecting" ? "Connecting…" : `${callType === "video" ? "Video" : "Voice"} call`}</h2>
            <div className="call-video-grid">
              <video ref={remoteVideoRef} autoPlay playsInline />
              {callType === "video" && <video ref={localVideoRef} autoPlay muted playsInline />}
            </div>
            {callError && <p className="call-error">{callError}</p>}
            <div className="call-controls">
              <button onClick={toggleMute}>{callMuted ? "Unmute" : "Mute"}</button>
              {callType === "video" && <button onClick={toggleCamera}>{cameraEnabled ? "Camera off" : "Camera on"}</button>}
              <button className="end-call-button" onClick={endCall}>End call</button>
            </div>
            <small>Calls may need a TURN relay to work across all networks.</small>
          </div>
        </div>
      )}

      {showCreate && (
        <div
          className="modal-overlay"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="create-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Create a post</h2>
              <button onClick={() => setShowCreate(false)}>×</button>
            </div>

            <form onSubmit={publishPost}>
              <div className="modal-user">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile" />
                ) : (
                  <div className="avatar-placeholder">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <strong>{displayName}</strong>
                  <span>@{username}</span>
                </div>
              </div>

              <textarea
                placeholder="What's on your mind?"
                value={newPost}
                onChange={(event) => setNewPost(event.target.value)}
                maxLength={2000}
                required
              />

              <div className="modal-footer">
                <span>{newPost.length}/2000</span>
                <button
                  type="submit"
                  disabled={publishing || !newPost.trim()}
                >
                  {publishing ? "Publishing..." : "Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;