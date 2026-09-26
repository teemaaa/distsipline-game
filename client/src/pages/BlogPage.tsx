
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from "@/components/ui/card";
import ReactMarkdown from 'react-markdown';
import {useEffect, useState} from "react";
import "./pages.css";
import LoadingSpinner from "@/components/ui/loading-spinner.tsx";
import {post} from "axios";

type Post = {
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
  const [showVideo, setShowVideo] = useState<string>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [likeLoading, setLikeLoading] = useState<number|null>(null);
  const [dislikeLoading, setDislikeLoading] = useState<number|null>(null);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">(() => (localStorage.getItem("blog_sort_order") as "desc" | "asc") || "desc");

  const toggleSortOrder = () => {
    const next = sortOrder === "desc" ? "asc" : "desc";
    setSortOrder(next);
    localStorage.setItem("blog_sort_order", next);
  };

  const fetchPosts = async () => {
    setPostsLoading(true);
    fetch("/api/blog").then(res => {
      res.json().then(obj => {
        setPosts([...obj])
        setPostsLoading(false);
      }).catch(() => setPostsLoading(false))
    })
  }

  useEffect(() => {
    fetchPosts().then();
  }, []);

  const likeHandle = (id: number) => {
    if (likeLoading) return;
    setLikeLoading(id);
    const myLike = localStorage.getItem(`l${id}`);
    const count = myLike ? -1 : 1
    fetch(`/api/blog/like/${id}`,
      {method: 'POST', headers: {'Content-Type': 'application/json'
        },  body: JSON.stringify({count})}
    ).then(res => {
      setPosts(posts.map(e => {
        if (e.message_id === id) {
          e.likes += count;
          console.log(e.likes);
        }
        return e;
      }));
      if (count > 0) {
        localStorage.setItem(`l${id}`, '1');
      } else {
        localStorage.removeItem(`l${id}`);
      }
      setLikeLoading(null);
      }).catch(() => setLikeLoading(null))
  }

  const dislikeHandle = (id: number) => {
    if (likeLoading) return;
    setDislikeLoading(id);
    const myLike = localStorage.getItem(`dl${id}`);
    const count = myLike ? -1 : 1
    fetch(`/api/blog/dislike/${id}`,
      {method: 'post', headers: {'Content-Type': 'application/json'
        }, body: JSON.stringify({count})}
    ).then(res => {
      setPosts(posts.map(e => {
        if (e.message_id === id) {
          e.dislikes += count;
        }
        return e;
      }));
      if (count > 0) {
        localStorage.setItem(`dl${id}`, '1');
      } else {
        localStorage.removeItem(`dl${id}`);
      }
      setDislikeLoading(null);
    }).catch(() => setDislikeLoading(null))
  }

  
  const sortedPosts = [...posts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const timeA = new Date(a.date).getTime() || a.message_id;
    const timeB = new Date(b.date).getTime() || b.message_id;
    return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
  });

  return (
    <div className="container max-w-4xl mx-auto py-6 mt-0">

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-2xl">Блог создателя игры</CardTitle>
            <button
              onClick={toggleSortOrder}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border bg-background hover:bg-muted transition-colors text-foreground shadow-sm"
              title="Переключить порядок постов"
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              <span>{sortOrder === "asc" ? "Сначала №1" : "Сначала новые"}</span>
            </button>
          </div>
          {/*<CardDescription>*/}
          {/*  от создателя игры*/}
          {/*</CardDescription>*/}
        </CardHeader>
      </Card>
      {!postsLoading && posts.length === 0 && <Card className={`mt-3 bg-accent`}>
        <CardContent className="pt-4 text-lg">Блог пока пуст.<br/>Переходите на <a className="font-bold underline" href="https://t.me/weakness_is_banned" target="_blank" rel="noopener noreferrer"><a href="https://t.me/bogdiscipliny" target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); if (window.Telegram?.WebApp?.openTelegramLink) { window.Telegram.WebApp.openTelegramLink("https://t.me/bogdiscipliny"); } else { window.open("https://t.me/bogdiscipliny", "_blank"); } }} className="text-blue-600 underline font-semibold cursor-pointer">телеграм-канал</a></a> создателя игры</CardContent>
      </Card>}
      {postsLoading ? <LoadingSpinner size="large" /> : <>
        {sortedPosts?.map(post => <Card className={`mt-3 post-card ${post.pinned ? 'bg-accent' : ''}`} key={post.message_id}>
          <CardDescription className="text-gray-500 my-3 mx-4">
            {new Date(post.date).toLocaleDateString()}
          </CardDescription>
          <CardContent>
          {!!post.image && <img width="100%" style={{borderRadius: "10px"}} alt="Фото" src={`https://bog-distsipliny.ru/uploads/${post.image}`} />}
          {!!post.video && <div style={{margin: "auto", width: "80%", position: "relative"}}>
            <video style={{width: "100%", borderRadius: "10px"}} width="100%" controls={false}
                   autoPlay={false} onClick={e => {
              e.preventDefault();
              setShowVideo(`https://bog-distsipliny.ru/uploads/${post.video}`);
            }}>
              <source src={`https://bog-distsipliny.ru/uploads/${post.video}`} type="video/mp4"/>
            </video>
            <div style={{
              width: "50px", height: "50px",
              position: "absolute", bottom: "25px", left: "50%",
              transform: "translateX(-25px)",
              backgroundImage: "url('/images/play.png')", backgroundSize: "contain",
              filter: "drop-shadow(0px 0px 20px #000)",
              zIndex: "3"
            }} onClick={e => {
              setShowVideo(`https://bog-distsipliny.ru/uploads/${post.video}`);
            }}></div>
          </div>}
            {!!post.video_note &&
              <video style={{margin: "auto", width: "80%", borderRadius: "50%"}} controls={false} autoPlay={false}
                     onClick={(e) => {
                       e.target.play()
                     }}>
                <source src={`https://bog-distsipliny.ru/uploads/${post.video_note}`} type="video/mp4"/>
              </video>}
            {!!post.text && <div className="mt-3">
              <ReactMarkdown>{post.text}</ReactMarkdown>
            </div>}
          </CardContent>
          <CardFooter className="flex items-center gap-5">

              <span className={`w-14 flex gap-2 items-center ${localStorage.getItem(`l${post.message_id}`) ? 'font-bold' : ''}`} onClick={() => likeHandle(post.message_id)}>👍  {likeLoading === post.message_id ? <LoadingSpinner size="small" /> : post.likes}</span>

              <span className={`w-14 flex gap-2 items-center ${localStorage.getItem(`dl${post.message_id}`) ? 'font-bold' : ''}`} onClick={() => dislikeHandle(post.message_id)}>👎 {dislikeLoading === post.message_id ? <LoadingSpinner size="small" /> : post.dislikes}</span>
          </CardFooter>
        </Card>)}
      </>}

      {!!showVideo &&
        <div style={{
          position: "fixed",
          top: "0",
          left: "0",
          bottom: "0",
          right: "0",
          width: "100vw",
          height: "100vh",
          background: "#000000",
          display: "flex",
          alignItems: "center",
          zIndex: "10"
        }}>
          <video width="100%" controls autoPlay={true}>
            <source src={showVideo} type="video/mp4"/>
          </video>
          <span style={{
            position: "absolute",
            zIndex: "1000",
            left: "25px", top: "30px",
            color: "#ffffff",
            fontSize: "40px",
            textShadow: "#000000 0px 0 20px, #000000 0px 0 20px"
          }}
                className="material-icons"
                onClick={() => {
                  setShowVideo(null);
                }}
          >arrow_back</span>
        </div>
      }
      {/*<Button style={{marginLeft: "auto", marginRight: "auto"}} className="flex gap-2 mt-6"><span className="material-icons mr-3">check_circle</span><a href="/rules">Правила игры</a></Button>*/}

    </div>
  );
}
