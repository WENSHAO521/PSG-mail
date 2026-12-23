import {getExtName} from "@/utils/file-utils.js";

// The colors people already know these files by, toned to the palette. Each
// reads on both the light and the dark sheet.
const FILE_ICONS = [
    { icon: 'psg:file-pdf',    color: '#D0453F', ext: ['pdf'] },
    { icon: 'psg:file-doc',    color: '#3F74D1', ext: ['doc', 'docx'] },
    { icon: 'psg:file-sheet',  color: '#2E8B62', ext: ['xls', 'csv', 'xlsx'] },
    { icon: 'psg:file-slides', color: '#CF6A35', ext: ['ppt', 'pptx', 'pps', 'potx', 'pot'] },
    { icon: 'psg:file-image',  color: '#B65C93', ext: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'jfif'] },
    { icon: 'psg:file-video',  color: '#7A6BD0', ext: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv'] },
    { icon: 'psg:file-audio',  color: '#C2527A', ext: ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'] },
    { icon: 'psg:file-zip',    color: '#A67B1E', ext: ['zip', 'rar', '7z', 'tar', 'tgz'] },
]
const OTHER_FILE = { icon: 'psg:file', color: '#6F7C94' }

export function getIconByName(filename) {
    const extName = getExtName(filename)
    const { icon, color } = FILE_ICONS.find(item => item.ext.includes(extName)) || OTHER_FILE
    return { icon, color, width: '24px', height: '24px' }
}
