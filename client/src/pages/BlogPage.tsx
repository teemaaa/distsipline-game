import ReactMarkdown from 'react-markdown';
import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import LoadingSpinner from "@/components/ui/loading-spinner.tsx";

interface Post {
  message_id: number;
  text?: string;
  video?: string;
  image?: string;
  video_note?: string;
  media_group_id?: string;
  date: string;
  pinned: boolean;
  likes: number;
  dislikes: number;
}

export default function BlogPage() {
  const [showVideo, setShowVideo] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [likeLoading, setLikeLoading] = useState<number | null>(null);
  const [dislikeLoading, setDislikeLoading] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">(() => {
    try {
      return (localStorage.getItem("blog_sort_order") as "desc" | "asc") || "desc";
    } catch {
      return "desc";
    }
  });

  const toggleSortOrder = () => {
    const next = sortOrder === "desc" ? "asc" : "desc";
    setSortOrder(next);
    try {
      localStorage.setItem("blog_sort_order", next);
    } catch {}
  };

  const fetchPosts = async () => {
    setPostsLoading(true);
    try {
      const res = await fetch("/api/blog");
      if (res.ok) {
        const obj = await res.json();
        if (Array.isArray(obj)) {
          setPosts(obj);
        }
      }
    } catch (e) {
      console.error("Error fetching blog posts:", e);
    } finally {
      setPostsLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const likeHandle = (id: number) => {
    if (likeLoading) return;
    setLikeLoading(id);
    const myLike = localStorage.getItem(`l${id}`);
    const count = myLike ? -1 : 1;
    fetch(`/api/blog/like/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count }),
    })
      .then(() => {
        setPosts((prev) =>
          prev.map((e) => (e.message_id === id ? { ...e, likes: e.likes + count } : e))
        );
        if (count > 0) {
          localStorage.setItem(`l${id}`, "1");
        } else {
          localStorage.removeItem(`l${id}`);
        }
      })
      .finally(() => setLikeLoading(null));
  };

  const dislikeHandle = (id: number) => {
    if (dislikeLoading) return;
    setDislikeLoading(id);
    const myDislike = localStorage.getItem(`dl${id}`);
    const count = myDislike ? -1 : 1;
    fetch(`/api/blog/dislike/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count }),
    })
      .then(() => {
        setPosts((prev) =>
          prev.map((e) => (e.message_id === id ? { ...e, dislikes: e.dislikes + count } : e))
        );
        if (count > 0) {
          localStorage.setItem(`dl${id}`, "1");
        } else {
          localStorage.removeItem(`dl${id}`);
        }
      })
      .finally(() => setDislikeLoading(null));
  };

  const sortedPosts = Array.isArray(posts)
    ? [...posts].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        const timeA = a.date ? new Date(a.date).getTime() : a.message_id;
        const timeB = b.date ? new Date(b.date).getTime() : b.message_id;
        return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
      })
    : [];

  return (
    <div className="container max-w-4xl mx-auto py-6 mt-0">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Блог создателя игры</CardTitle>
            <button
              type="button"
              onClick={toggleSortOrder}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border bg-background hover:bg-muted text-foreground transition-colors shadow-sm shrink-0"
              title="Переключить порядок постов"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m3 16 4 4 4-4" />
                <path d="M7 20V4" />
                <path d="m21 8-4-4-4 4" />
                <path d="M17 4v16" />
              </svg>
              <span>{sortOrder === "asc" ? "Сначала #1" : "Сначала новые"}</span>
            </button>
          </div>
        </CardHeader>
      </Card>

      {!postsLoading && posts.length === 0 && (
        <Card className="mt-3 bg-accent">
          <CardContent className="pt-4 text-lg">
            Блог пока пуст.
            <br />
            Переходите на{" "}
            <a
              href="https://t.me/bogdiscipliny"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                if ((window as any).Telegram?.WebApp?.openTelegramLink) {
                  (window as any).Telegram.WebApp.openTelegramLink("https://t.me/bogdiscipliny");
                } else {
                  window.open("https://t.me/bogdiscipliny", "_blank");
                }
              }}
              className="text-blue-600 underline font-semibold cursor-pointer"
            >
              телеграм-канал
            </a>{" "}
            создателя игры
          </CardContent>
        </Card>
      )}

      {postsLoading ? (
        <LoadingSpinner size="large" />
      ) : (
        <>
          {sortedPosts.map((post) => (
            <Card className={`mt-3 post-card ${post.pinned ? "bg-accent" : ""}`} key={post.message_id}>
              <CardDescription className="text-gray-500 my-3 mx-4">
                {post.date ? new Date(post.date).toLocaleDateString() : ""}
              </CardDescription>
              <CardContent>
                {!!post.image && (
                  <img
                    width="100%"
                    style={{ borderRadius: "10px" }}
                    alt="Фото"
                    src={`https://bog-distsipliny.ru/uploads/${post.image}`}
                  />
                )}
                {!!post.video && (
                  <video
                    src={`https://bog-distsipliny.ru/uploads/${post.video}`}
                    controls
                    width="100%"
                    style={{ borderRadius: "10px" }}
                  />
                )}
                {!!post.video_note && (
                  <video
                    src={`https://bog-distsipliny.ru/uploads/${post.video_note}`}
                    controls
                    width="100%"
                    style={{ borderRadius: "50%", aspectRatio: "1/1" }}
                  />
                )}
                {post.text && (
                  <div className="mt-3 text-sm leading-relaxed prose prose-sm max-w-none break-words">
                    <ReactMarkdown
                      components={{
                        p: ({ node, ...props }) => <p className="mb-2 whitespace-pre-wrap" {...props} />,
                        strong: ({ node, ...props }) => <strong className="font-bold text-foreground" {...props} />,
                        em: ({ node, ...props }) => <em className="italic" {...props} />,
                      }}
                    >
                      {post.text}
                    </ReactMarkdown>
                  </div>
                )}

                <div className="flex items-center gap-4 mt-4 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => likeHandle(post.message_id)}
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                  >
                    👍 <span>{post.likes || 0}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => dislikeHandle(post.message_id)}
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                  >
                    👎 <span>{post.dislikes || 0}</span>
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
