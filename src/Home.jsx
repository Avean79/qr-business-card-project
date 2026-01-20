export default function Home({ onStart }) {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center 
                        bg-slate-900 text-white text-center p-8">

            <h1 className="text-5xl font-bold mb-6">QR Business Card Generator</h1>

            <p className="text-xl opacity-80 mb-10 max-w-2xl">
                Create personalised business cards in the form of QR codes: with text, QR only, with different styles and professional themes.
            </p>

            <button
                onClick={onStart}
                className="px-10 py-4 bg-blue-500 hover:bg-blue-600 rounded-xl text-xl font-semibold"
            >
                 Start creating a business card
            </button>
        </div>
    );
}
